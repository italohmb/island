import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { checkCvPdfs, computeCvHashes, cvInputs, staleLocales } from "../../scripts/lib/cv-hash.ts";

const roots: string[] = [];
afterEach(() => roots.splice(0).forEach((r) => rmSync(r, { recursive: true, force: true })));

function write(root: string, rel: string, text: string) {
  mkdirSync(dirname(join(root, rel)), { recursive: true });
  writeFileSync(join(root, rel), text);
}

function project(): string {
  const root = mkdtempSync(join(tmpdir(), "island-cv-"));
  roots.push(root);
  for (const l of ["pt", "en"]) {
    write(root, `content/cv/${l}.json`, `{"l":"${l}"}`);
    write(root, `content/profile/${l}.json`, "{}");
    write(root, `public/cv-${l}.pdf`, "%PDF");
    write(root, `messages/${l}.json`, JSON.stringify({ nav: { home: l }, cv: { skills: l } }));
  }
  write(root, "content/profile.json", "{}");
  write(root, "src/components/cv/CvDocument.tsx", "a");
  write(root, "src/components/cv/format.ts", "b");
  write(root, "src/styles/print.css", "c");
  write(root, "src/styles/fonts.ts", "d");
  write(root, "src/styles/globals.css", "e");
  write(root, "src/app/[locale]/about/page.tsx", "f");
  write(root, "scripts/generate-cv-pdf.ts", "g");
  write(root, "public/cv-pdf.hash.json", JSON.stringify(computeCvHashes(root)));
  return root;
}

describe("CV PDF hash", () => {
  it("declares data, layout, font and global style inputs", () => {
    expect(cvInputs("pt")).toEqual(
      expect.arrayContaining([
        "content/cv/pt.json",
        "src/components/cv",
        "src/styles/print.css",
        "src/styles/fonts.ts",
        "src/styles/globals.css",
        "messages/pt.json#cv",
        "src/app/[locale]/about/page.tsx",
        "scripts/generate-cv-pdf.ts",
      ]),
    );
  });

  it("is stable and different per locale", () => {
    const root = project();
    expect(computeCvHashes(root)).toEqual(computeCvHashes(root));
    expect(computeCvHashes(root).pt).not.toBe(computeCvHashes(root).en);
  });

  it("is fresh right after recording", () => {
    expect(checkCvPdfs(project())).toEqual([]);
  });

  it.each([
    ["content/cv/pt.json", ["PT"]],
    ["content/profile.json", ["PT", "EN"]],
    ["src/components/cv/format.ts", ["PT", "EN"]],
    ["src/styles/fonts.ts", ["PT", "EN"]],
    ["src/styles/globals.css", ["PT", "EN"]],
    ["src/app/[locale]/about/page.tsx", ["PT", "EN"]],
    ["scripts/generate-cv-pdf.ts", ["PT", "EN"]],
  ])("changing %s makes %j stale", (file, stale) => {
    const root = project();
    write(root, file, "changed");
    const problems = checkCvPdfs(root);
    expect(problems.map((p) => p.slice(0, 2))).toEqual(stale);
    expect(problems.every((p) => p.includes("out of date"))).toBe(true);
  });

  it("tracks only the cv section of the UI messages (section labels and PDF title)", () => {
    const root = project();
    write(
      root,
      "messages/en.json",
      JSON.stringify({ nav: { home: "changed" }, cv: { skills: "en" } }),
    );
    expect(checkCvPdfs(root)).toEqual([]);
    write(
      root,
      "messages/en.json",
      JSON.stringify({ nav: { home: "en" }, cv: { skills: "Stack" } }),
    );
    expect(staleLocales(root)).toEqual(["en"]);
    write(root, "messages/pt.json", JSON.stringify({ nav: { home: "pt" } }));
    expect(staleLocales(root)).toEqual(["pt", "en"]);
  });

  it("detects a new file in the CV components folder", () => {
    const root = project();
    write(root, "src/components/cv/New.tsx", "x");
    expect(checkCvPdfs(root)).toHaveLength(2);
  });

  it("reports a missing PDF and a missing record", () => {
    const root = project();
    rmSync(join(root, "public/cv-en.pdf"));
    expect(checkCvPdfs(root)).toEqual(["EN: public/cv-en.pdf is missing"]);
    rmSync(join(root, "public/cv-pdf.hash.json"));
    expect(checkCvPdfs(root)[0]).toContain("cv-pdf.hash.json is missing");
  });

  it("staleLocales returns only the out-of-date locales (Spec 003 R9)", () => {
    const root = project();
    expect(staleLocales(root)).toEqual([]);
    write(root, "content/cv/en.meta.json", '{"sourceHash":"x"}');
    write(root, "content/profile/en.meta.json", "{}");
    expect(staleLocales(root)).toEqual([]);
    write(root, "content/profile/en.json", '{"changed":true}');
    expect(staleLocales(root)).toEqual(["en"]);
    rmSync(join(root, "public/cv-pt.pdf"));
    expect(staleLocales(root)).toEqual(["pt", "en"]);
    rmSync(join(root, "public/cv-pdf.hash.json"));
    expect(staleLocales(root)).toEqual(["pt", "en"]);
  });
});
