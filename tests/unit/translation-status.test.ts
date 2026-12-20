import { rmSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  ciReport,
  formatStatusTable,
  getStatus,
  parseStatusArgs,
  statusToJson,
} from "../../src/lib/translation/status.ts";
import {
  cleanupRepos,
  enPost,
  makeRepo,
  postHash,
  PT_POST,
  read,
  write,
} from "./helpers/temp-repo.ts";

afterEach(cleanupRepos);
const opts = { postsDir: "content/posts" };
const byId = (root: string) =>
  Object.fromEntries(getStatus(root, opts).items.map((i) => [i.id, i]));

describe("translate:status classification (data-model.md State rules)", () => {
  it("reports every item ok in a synced repo", () => {
    const result = getStatus(makeRepo(), opts);
    expect(result.errors).toEqual([]);
    expect(result.items.every((i) => i.state === "ok")).toBe(true);
    expect(result.counts).toEqual({ missing: 0, stale: 0, ok: 5, orphan: 0 });
  });

  it("marks a changed PT post stale (PT changed) and keeps the rest ok", () => {
    const root = makeRepo();
    write(root, "content/posts/ola-mundo/pt.mdx", PT_POST.replace("Texto com", "Um texto com"));
    const items = byId(root);
    expect(items["content/posts/ola-mundo/pt.mdx"]).toMatchObject({
      state: "stale",
      reason: "PT changed",
      status: "reviewed",
    });
    expect(Object.values(items).filter((i) => i.state !== "ok")).toHaveLength(1);
  });

  it("keeps a post ok when only tags or published change (US1 scenario 4)", () => {
    const root = makeRepo();
    write(
      root,
      "content/posts/ola-mundo/pt.mdx",
      PT_POST.replace("tags: [teste]", "tags: [teste, outra]").replace(
        "published: true",
        "published: false",
      ),
    );
    expect(byId(root)["content/posts/ola-mundo/pt.mdx"]!.state).toBe("ok");
  });

  it("reports missing and orphan items", () => {
    const root = makeRepo();
    write(root, "content/posts/novo/pt.mdx", PT_POST);
    rmSync(join(root, "content/about/pt.json"));
    const items = byId(root);
    expect(items["content/posts/novo/pt.mdx"]!.state).toBe("missing");
    expect(items["content/about/pt.json"]!.state).toBe("orphan");
  });

  it("marks items without valid metadata stale (no metadata)", () => {
    const root = makeRepo();
    rmSync(join(root, "messages/en.meta.json"));
    write(root, "content/cv/en.meta.json", { sourceHash: "x", translationStatus: "auto" });
    write(root, "content/posts/ola-mundo/en.mdx", enPost(null));
    const items = byId(root);
    for (const id of ["messages/pt.json", "content/cv/pt.json", "content/posts/ola-mundo/pt.mdx"]) {
      expect(items[id]).toMatchObject({ state: "stale", reason: "no metadata" });
    }
    expect(items["content/cv/pt.json"]!.status).toBe("auto");
  });

  it("marks a changed JSON item stale, whatever its key order", () => {
    const root = makeRepo();
    write(root, "messages/pt.json", { nav: { hello: "Olá {name}", home: "Início" } });
    expect(byId(root)["messages/pt.json"]!.state).toBe("ok");
    write(root, "messages/pt.json", { nav: { hello: "Oi {name}", home: "Início" } });
    expect(byId(root)["messages/pt.json"]).toMatchObject({ state: "stale", reason: "PT changed" });
  });

  it("never lists a reviewed ok item as pending (US1 scenario 5)", () => {
    const root = makeRepo();
    expect(byId(root)["content/cv/pt.json"]).toMatchObject({ state: "ok", status: "reviewed" });
  });

  it("collects unreadable files as errors", () => {
    const root = makeRepo();
    write(root, "content/cv/pt.json", "{ broken");
    expect(getStatus(root, opts).errors[0]).toMatch(/JSON/);
  });
});

describe("translate:status output (contracts/scripts.md)", () => {
  it("prints a table with state, status, kind, path, reason and a summary", () => {
    const root = makeRepo();
    write(root, "content/posts/novo/pt.mdx", PT_POST);
    write(root, "content/cv/pt.json", {
      ...JSON.parse(read(root, "content/cv/pt.json")),
      summary: "Novo",
    });
    const table = formatStatusTable(getStatus(root, opts)).split("\n");
    expect(table[0]).toMatch(/^STATE\s+STATUS\s+KIND\s+PATH$/);
    expect(table).toContainEqual(
      expect.stringMatching(/^stale\s+reviewed\s+json\s+content\/cv\/pt\.json\s+\(PT changed\)$/),
    );
    expect(table).toContainEqual(
      expect.stringMatching(/^missing\s+-\s+post\s+content\/posts\/novo\/pt\.mdx$/),
    );
    expect(table.at(-1)).toBe("6 items: 1 missing, 1 stale, 4 ok, 0 orphan");
  });

  it("prints the same data as JSON", () => {
    const json = statusToJson(getStatus(makeRepo(), opts));
    expect(json.counts.ok).toBe(5);
    expect(json.items[0]).toEqual({
      id: "content/about/pt.json",
      kind: "json",
      ptPath: "content/about/pt.json",
      enPath: "content/about/en.json",
      metaPath: "content/about/en.meta.json",
      state: "ok",
      status: "reviewed",
      reason: null,
      storedHash: json.items[0]!.storedHash,
    });
    expect(json.items[0]!.storedHash).toMatch(/^[a-f0-9]{64}$/);
  });
});

describe("translate:status --ci (US4)", () => {
  it("exits 0 without annotations when everything is ok", () => {
    const report = ciReport(getStatus(makeRepo(), opts));
    expect(report.exitCode).toBe(0);
    expect(report.lines.filter((l) => l.startsWith("::"))).toEqual([]);
  });

  it("warns on stale items and still exits 0", () => {
    const root = makeRepo();
    write(root, "content/posts/ola-mundo/pt.mdx", PT_POST.replace("Texto", "Outro texto"));
    const report = ciReport(getStatus(root, opts));
    expect(report.exitCode).toBe(0);
    expect(report.lines).toContain(
      "::warning file=content/posts/ola-mundo/en.mdx::translation is stale (PT changed)",
    );
  });

  it("fails on missing and orphan items, naming them", () => {
    const root = makeRepo();
    write(root, "content/posts/novo/pt.mdx", PT_POST);
    rmSync(join(root, "content/about/pt.json"));
    const report = ciReport(getStatus(root, opts));
    expect(report.exitCode).toBe(1);
    expect(report.lines.some((l) => l.startsWith("::error file=content/posts/novo/pt.mdx::"))).toBe(
      true,
    );
    expect(report.lines.some((l) => l.startsWith("::error file=content/about/en.json::"))).toBe(
      true,
    );
  });

  it("is consistent with the post hash helper", () => {
    const root = makeRepo();
    expect(byId(root)["content/posts/ola-mundo/pt.mdx"]!.ptHash).toBe(postHash(root, "ola-mundo"));
  });
});

describe("translate:status CLI arguments (#41)", () => {
  it("accepts --ci and --json", () => {
    expect(parseStatusArgs([])).toEqual({ ok: true, ci: false, json: false });
    expect(parseStatusArgs(["--ci"])).toEqual({ ok: true, ci: true, json: false });
    expect(parseStatusArgs(["--json"])).toEqual({ ok: true, ci: false, json: true });
  });

  it("rejects unknown arguments instead of ignoring them", () => {
    const parsed = parseStatusArgs(["--jsn", "x"]);
    expect(parsed.ok).toBe(false);
    expect(!parsed.ok && parsed.message).toMatch(/^unknown argument: --jsn, x\nusage:/);
  });
});
