import { existsSync, rmSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { jsonSourceHash } from "../../src/lib/translation/hash.ts";
import { baseline, stamp } from "../../src/lib/translation/stamp.ts";
import { getStatus } from "../../src/lib/translation/status.ts";
import {
  cleanupRepos,
  EN_POST_BODY,
  enPost,
  JSON_PAIRS,
  makeRepo,
  postHash,
  PT_POST,
  read,
  write,
} from "./helpers/temp-repo.ts";

afterEach(cleanupRepos);
const opts = { postsDir: "content/posts" };

describe("translate:stamp --baseline (FR-008)", () => {
  it("creates a reviewed sidecar with the PT hash for each JSON item without one", () => {
    const root = makeRepo({ sidecars: false });
    const before = read(root, "content/posts/ola-mundo/en.mdx");
    const out = baseline(root, opts);
    expect(out.filter((o) => o.result === "stamped").map((o) => o.path)).toEqual([
      "content/about/en.meta.json",
      "content/cv/en.meta.json",
      "content/profile/en.meta.json",
      "messages/en.meta.json",
    ]);
    expect(read(root, "messages/en.meta.json")).toBe(
      `{\n  "sourceHash": "${jsonSourceHash(JSON_PAIRS.messages!.pt)}",\n  "translationStatus": "reviewed"\n}\n`,
    );
    expect(read(root, "content/posts/ola-mundo/en.mdx")).toBe(before);
  });

  it("skips items that already have a sidecar and leaves them unchanged", () => {
    const root = makeRepo();
    rmSync(join(root, "content/about/en.meta.json"));
    const cvMeta = read(root, "content/cv/en.meta.json");
    const out = baseline(root, opts);
    expect(out.find((o) => o.path === "content/cv/en.meta.json")).toMatchObject({
      result: "skipped",
      reason: "sidecar already exists",
    });
    expect(out.find((o) => o.path === "content/about/en.meta.json")?.result).toBe("stamped");
    expect(read(root, "content/cv/en.meta.json")).toBe(cvMeta);
  });

  it("does not create a sidecar when the EN file is missing", () => {
    const root = makeRepo({ sidecars: false });
    rmSync(join(root, "content/about/en.json"));
    baseline(root, opts);
    expect(existsSync(join(root, "content/about/en.meta.json"))).toBe(false);
  });
});

const state = (root: string, id: string) => getStatus(root, opts).items.find((i) => i.id === id)!;
const POST = "content/posts/ola-mundo";

/** Repo where the PT post, the PT CV and the PT messages changed, so those EN items are stale. */
function staleRepo(status: "auto" | "reviewed" = "auto") {
  const root = makeRepo();
  write(root, `${POST}/pt.mdx`, PT_POST.replace("Texto com", "Um texto com"));
  write(root, `${POST}/en.mdx`, enPost("a".repeat(64), status));
  write(root, "content/cv/pt.json", {
    ...(JSON_PAIRS["content/cv"]!.pt as object),
    summary: "Novo",
  });
  write(root, "content/cv/en.meta.json", { sourceHash: "b".repeat(64), translationStatus: status });
  write(root, "messages/pt.json", { nav: { home: "Início", hello: "Olá de novo {name}" } });
  return root;
}

describe("translate:stamp default mode (US2, FR-007, FR-014)", () => {
  it("stamps a valid post by editing only the two metadata lines", () => {
    const root = staleRepo();
    const before = read(root, `${POST}/en.mdx`);
    const out = stamp(root, [`${POST}/en.mdx`], opts);
    expect(out).toEqual([{ path: `${POST}/en.mdx`, result: "stamped", reason: "auto" }]);
    const after = read(root, `${POST}/en.mdx`);
    expect(after).toBe(before.replace("a".repeat(64), postHash(root, "ola-mundo")));
    expect(state(root, `${POST}/pt.mdx`)).toMatchObject({ state: "ok", status: "auto" });
  });

  it("adds sourceHash to a new EN post (validated with the computed hash)", () => {
    const root = makeRepo();
    write(root, "content/posts/novo/pt.mdx", PT_POST);
    write(root, "content/posts/novo/en.mdx", enPost(null, "auto"));
    expect(stamp(root, ["content/posts/novo/pt.mdx"], opts)[0]!.result).toBe("stamped");
    const text = read(root, "content/posts/novo/en.mdx");
    expect(text).toContain(`translationStatus: auto\nsourceHash: "${postHash(root, "novo")}"\n---`);
    expect(text.endsWith(EN_POST_BODY)).toBe(true);
  });

  it("writes an auto sidecar for a JSON item", () => {
    const root = staleRepo();
    expect(stamp(root, ["content/cv/en.json"], opts)[0]!.result).toBe("stamped");
    expect(JSON.parse(read(root, "content/cv/en.meta.json"))).toEqual({
      sourceHash: jsonSourceHash(JSON.parse(read(root, "content/cv/pt.json"))),
      translationStatus: "auto",
    });
  });

  it.each([
    [
      "schema error",
      "content/cv/en.json",
      (r: string) => write(r, "content/cv/en.json", { summary: "x" }),
    ],
    [
      "message key mismatch",
      "messages/en.json",
      (r: string) => write(r, "messages/en.json", { nav: { home: "Home" } }),
    ],
    [
      "placeholder mismatch",
      "messages/en.json",
      (r: string) => write(r, "messages/en.json", { nav: { home: "Home", hello: "Hi {nome}" } }),
    ],
    [
      "preservation error (JSON)",
      "content/cv/en.json",
      (r: string) => {
        const en = JSON.parse(read(r, "content/cv/en.json"));
        en.experience[0].start = "2021-02";
        write(r, "content/cv/en.json", en);
      },
    ],
    [
      "preservation error (post URL)",
      `${POST}/en.mdx`,
      (r: string) =>
        write(
          r,
          `${POST}/en.mdx`,
          enPost("a".repeat(64), "auto", EN_POST_BODY.replace("/a)", "/b)")),
        ),
    ],
    [
      "MDX compile error",
      `${POST}/en.mdx`,
      (r: string) => write(r, `${POST}/en.mdx`, enPost("a".repeat(64), "auto", "\n<Broken\n")),
    ],
    [
      "frontmatter schema error",
      `${POST}/en.mdx`,
      (r: string) =>
        write(
          r,
          `${POST}/en.mdx`,
          enPost("a".repeat(64), "auto").replace('summary: "A short summary."\n', ""),
        ),
    ],
  ])("refuses on %s and writes nothing", (_label, path, breakIt) => {
    const root = staleRepo();
    breakIt(root);
    const meta = read(root, "content/cv/en.meta.json");
    const en = read(root, path);
    const out = stamp(root, [path], opts);
    expect(out[0]!.result).toBe("refused");
    expect(out[0]!.reason).toMatch(/^validation failed/);
    expect(read(root, path)).toBe(en);
    expect(read(root, "content/cv/en.meta.json")).toBe(meta);
  });

  it("refuses a missing EN file and an unknown path", () => {
    const root = makeRepo();
    write(root, "content/posts/novo/pt.mdx", PT_POST);
    expect(stamp(root, ["content/posts/novo/pt.mdx", "content/tags.json"], opts)).toEqual([
      { path: "content/posts/novo/en.mdx", result: "refused", reason: "EN file missing" },
      { path: "content/tags.json", result: "refused", reason: "not a translatable item" },
    ]);
  });
});

describe("translate:stamp protection of reviewed items (US3, FR-011)", () => {
  it("--reviewed marks an up-to-date item reviewed without changing the hash", () => {
    const root = staleRepo();
    stamp(root, [`${POST}/en.mdx`, "content/cv/en.json"], opts);
    const hash = JSON.parse(read(root, "content/cv/en.meta.json")).sourceHash;
    const out = stamp(root, [`${POST}/en.mdx`, "content/cv/en.json"], { ...opts, reviewed: true });
    expect(out.map((o) => o.result)).toEqual(["stamped", "stamped"]);
    expect(JSON.parse(read(root, "content/cv/en.meta.json"))).toEqual({
      sourceHash: hash,
      translationStatus: "reviewed",
    });
    expect(read(root, `${POST}/en.mdx`)).toContain("translationStatus: reviewed\n");
    expect(state(root, `${POST}/pt.mdx`)).toMatchObject({ state: "ok", status: "reviewed" });
  });

  it("--reviewed refuses a stale item", () => {
    const root = staleRepo();
    const before = read(root, "content/cv/en.meta.json");
    const out = stamp(root, ["content/cv/en.json"], { ...opts, reviewed: true });
    expect(out[0]).toMatchObject({ result: "refused" });
    expect(out[0]!.reason).toMatch(/^item is stale \(PT changed\)/);
    expect(read(root, "content/cv/en.meta.json")).toBe(before);
  });

  it("the default mode refuses to downgrade a reviewed, up-to-date item", () => {
    const root = makeRepo();
    const post = read(root, `${POST}/en.mdx`);
    const meta = read(root, "messages/en.meta.json");
    const out = stamp(root, [`${POST}/en.mdx`, "messages/en.json"], opts);
    expect(out.map((o) => o.result)).toEqual(["refused", "refused"]);
    expect(out[0]!.reason).toMatch(/already reviewed and up to date/);
    expect(read(root, `${POST}/en.mdx`)).toBe(post);
    expect(read(root, "messages/en.meta.json")).toBe(meta);
  });

  it("after the owner confirms, a reviewed stale item is stamped as auto", () => {
    const root = staleRepo("reviewed");
    const out = stamp(root, [`${POST}/en.mdx`, "content/cv/en.json"], opts);
    expect(out.map((o) => o.result)).toEqual(["stamped", "stamped"]);
    expect(state(root, `${POST}/pt.mdx`)).toMatchObject({ state: "ok", status: "auto" });
    expect(state(root, "content/cv/pt.json")).toMatchObject({ state: "ok", status: "auto" });
  });
});
