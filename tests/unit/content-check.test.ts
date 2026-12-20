import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { sourceHash } from "../../src/lib/blog/source-hash.ts";
import { checkContent, checkContentDetailed } from "../../src/lib/content/check.ts";
import { jsonSourceHash } from "../../src/lib/translation/hash.ts";

const cv = (extraHighlight = false) => ({
  summary: "Resumo",
  experience: [
    {
      organization: "Org",
      role: "Role",
      start: "2020-02",
      end: "2026-02",
      highlights: [
        { title: "A", period: "2025", text: "Texto" },
        ...(extraHighlight ? [{ text: "Extra" }] : []),
      ],
    },
  ],
  education: [{ institution: "UFCG", degree: "BSc", kind: "degree", year: "2019" }],
  skills: [{ group: "Langs", items: ["Python"] }],
  languages: [{ language: "Português", proficiency: "Nativo" }],
});

/** Adds a `reviewed` sidecar matching each PT JSON file (Spec 003 data-model.md TranslationMeta). */
function withSidecars(files: Record<string, unknown>): Record<string, unknown> {
  for (const dir of ["messages", "content/profile", "content/about", "content/cv"]) {
    files[`${dir}/en.meta.json`] = {
      sourceHash: jsonSourceHash(files[`${dir}/pt.json`]),
      translationStatus: "reviewed",
    };
  }
  return files;
}

function validFiles(): Record<string, unknown> {
  return withSidecars({
    "messages/pt.json": { nav: { home: "Início", hello: "Olá {name}" } },
    "messages/en.json": { nav: { home: "Home", hello: "Hi {name}" } },
    "content/profile.json": {
      name: "Nome",
      links: [{ kind: "email", url: "mailto:contato@italohmb.dev", label: "contato@italohmb.dev" }],
    },
    "content/profile/pt.json": { role: "R", location: "L", intro: "I", placeholder: false },
    "content/profile/en.json": { role: "R", location: "L", intro: "I", placeholder: false },
    "content/about/pt.json": { paragraphs: ["P"], placeholder: false },
    "content/about/en.json": { paragraphs: ["P"], placeholder: false },
    "content/cv/pt.json": cv(),
    "content/cv/en.json": cv(),
  });
}

const roots: string[] = [];
function setup(files: Record<string, unknown>, raw: Record<string, string> = {}): string {
  const root = mkdtempSync(join(tmpdir(), "island-content-"));
  roots.push(root);
  for (const [rel, value] of Object.entries(files)) {
    if (value === undefined) continue;
    mkdirSync(dirname(join(root, rel)), { recursive: true });
    writeFileSync(join(root, rel), JSON.stringify(value));
  }
  for (const [rel, text] of Object.entries(raw)) writeFileSync(join(root, rel), text);
  return root;
}
afterEach(() => roots.splice(0).forEach((r) => rmSync(r, { recursive: true, force: true })));

describe("checkContent", () => {
  it("passes for valid content", () => {
    expect(checkContent(setup(validFiles()))).toEqual([]);
  });

  it("fails when an EN counterpart is missing", () => {
    const files = validFiles();
    delete files["content/about/en.json"];
    expect(checkContent(setup(files))).toContain(
      "missing EN counterpart for content/about/pt.json",
    );
  });

  it("names file and JSON path on schema errors", () => {
    const files = validFiles();
    const broken = cv();
    broken.experience[0]!.highlights[0]!.text = "";
    files["content/cv/en.json"] = broken;
    const errors = checkContent(setup(files));
    expect(
      errors.some((e) => e.startsWith("content/cv/en.json: experience[0].highlights[0].text")),
    ).toBe(true);
  });

  it("rejects start after end", () => {
    const files = validFiles();
    const broken = cv();
    broken.experience[0]!.start = "2027-01";
    files["content/cv/pt.json"] = broken;
    expect(checkContent(setup(files)).some((e) => e.includes("experience[0].end"))).toBe(true);
  });

  it("reports missing and extra message keys and placeholder mismatch", () => {
    const files = validFiles();
    files["messages/en.json"] = { nav: { hello: "Hi {person}", extra: "x" } };
    const errors = checkContent(setup(files));
    expect(errors).toContain("messages/en.json: missing key nav.home");
    expect(errors).toContain("messages/en.json: extra key nav.extra (not in PT)");
    expect(errors).toContain("messages/en.json: placeholders of nav.hello differ from PT");
  });

  it("reports CV structural differences between locales", () => {
    const files = validFiles();
    files["content/cv/pt.json"] = cv(true);
    expect(checkContent(setup(files))).toContain(
      "content/cv/en.json: experience[0].highlights has 1 items, PT has 2",
    );
  });

  it("rejects a phone field, phone numbers and other email addresses", () => {
    const files = validFiles();
    files["content/profile.json"] = { ...(files["content/profile.json"] as object), phone: "x" };
    files["content/profile/pt.json"] = {
      role: "R",
      location: "L",
      intro: "Ligue +55 (83) 99999-0000 ou fulano@example.com",
      placeholder: false,
    };
    const errors = checkContent(setup(files));
    expect(errors.some((e) => e.startsWith("content/profile.json") && e.includes("phone"))).toBe(
      true,
    );
    expect(errors.some((e) => e.includes("phone numbers must not be published"))).toBe(true);
    expect(errors.some((e) => e.includes('"fulano@example.com" must not be published'))).toBe(true);
  });

  it("flags placeholder content only in release mode", () => {
    const files = validFiles();
    files["content/about/pt.json"] = { paragraphs: ["P"], placeholder: true };
    const root = setup(files);
    expect(checkContent(root)).toEqual([]);
    expect(checkContent(root, { release: true })).toEqual([
      "placeholder content must be replaced before release: content/about/pt.json",
      "content/posts: at least one published post is required before release",
    ]);
  });

  it("requires valid translation metadata for every EN JSON file (Spec 003 FR-006)", () => {
    const files = validFiles();
    delete files["messages/en.meta.json"];
    files["content/cv/en.meta.json"] = { sourceHash: "abc", translationStatus: "auto" };
    const errors = checkContent(setup(files));
    expect(errors).toContain(
      "messages/en.meta.json: missing translation metadata (run npm run translate:stamp -- messages/en.json)",
    );
    expect(errors.some((e) => e.startsWith("content/cv/en.meta.json: sourceHash"))).toBe(true);
  });

  it("rejects a sidecar without its EN file", () => {
    const files = validFiles();
    delete files["content/about/en.json"];
    expect(checkContent(setup(files))).toContain(
      "content/about/en.meta.json: sidecar without content/about/en.json",
    );
  });

  it("warns (does not fail) on a stale JSON item", () => {
    const files = validFiles();
    files["content/about/pt.json"] = { paragraphs: ["Outro"], placeholder: false };
    const result = checkContentDetailed(setup(files));
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([
      "content/about/en.json: translation may be stale (PT changed since content/about/en.meta.json was stamped)",
    ]);
  });

  it("accepts a valid auto sidecar without errors or warnings (FR-021)", () => {
    const files = validFiles();
    files["content/cv/en.meta.json"] = {
      sourceHash: jsonSourceHash(files["content/cv/pt.json"]),
      translationStatus: "auto",
    };
    expect(checkContentDetailed(setup(files))).toEqual({ errors: [], warnings: [] });
  });

  it("reports invalid JSON", () => {
    const files = validFiles();
    delete files["content/about/en.json"];
    const root = setup(files, { "content/about/en.json": "{ not json" });
    expect(
      checkContent(root).some((e) => e.startsWith("content/about/en.json: invalid JSON")),
    ).toBe(true);
  });
});

// ---- Posts and tags (Spec 002, contracts/content-schemas.md "Validation" 1–9) ----

const PT_BODY = "Texto do post.\n";
const ptFm = (extra = "") =>
  `---\ntitle: "Título"\ndate: 2026-12-18\nsummary: "Resumo."\ntags: [dados]\npublished: true\ntranslationStatus: source\n${extra}---\n`;
const HASH = sourceHash({ title: "Título", summary: "Resumo.", body: PT_BODY });
const enFm = (extra = "", hash: string | null = HASH) =>
  `---\ntitle: "Title"\ndate: 2026-12-18\nsummary: "Summary."\ntags: [dados]\npublished: true\ntranslationStatus: reviewed\n${hash ? `sourceHash: "${hash}"\n` : ""}${extra}---\n`;

function postRoot(raw: Record<string, string>, withTags = true): string {
  const files = validFiles();
  if (withTags) files["content/tags.json"] = { dados: { pt: "Dados", en: "Data" } };
  const root = setup(files);
  for (const [rel, text] of Object.entries(raw)) {
    mkdirSync(dirname(join(root, rel)), { recursive: true });
    writeFileSync(join(root, rel), text);
  }
  return root;
}
const validPost = (slug = "um-post") => ({
  [`content/posts/${slug}/pt.mdx`]: ptFm() + PT_BODY,
  [`content/posts/${slug}/en.mdx`]: enFm() + "Post text.\n",
});
const check = (root: string, release = false) =>
  checkContentDetailed(root, { postsDir: "content/posts", release });

describe("checkContent: posts and tags", () => {
  it("passes for a valid post and counts it for release", () => {
    const root = postRoot(validPost());
    expect(check(root)).toEqual({ errors: [], warnings: [] });
    expect(check(root, true).errors).toEqual([]);
  });

  it("1. rejects a folder name that is not a slug", () => {
    expect(check(postRoot(validPost("Meu_Post"))).errors).toContain(
      "content/posts/Meu_Post: folder name must be a lowercase kebab-case slug",
    );
  });

  it("2. a PT post without EN fails naming the slug (FR-032)", () => {
    const root = postRoot({ "content/posts/so-pt/pt.mdx": ptFm() + PT_BODY });
    expect(check(root).errors).toContain(
      "content/posts/so-pt: missing en.mdx (every post needs PT and EN)",
    );
  });

  it("3. names the file and field of a schema error", () => {
    const root = postRoot({
      ...validPost(),
      "content/posts/um-post/pt.mdx":
        ptFm("autor: x\n").replace("2026-12-18", "2026-02-30") + PT_BODY,
    });
    const errors = check(root).errors;
    expect(errors.some((e) => e.startsWith("content/posts/um-post/pt.mdx: date"))).toBe(true);
    expect(
      errors.some((e) => e.startsWith("content/posts/um-post/pt.mdx") && e.includes("autor")),
    ).toBe(true);
  });

  it("4. published, date and tags must match between PT and EN", () => {
    const root = postRoot({
      "content/posts/um-post/pt.mdx": ptFm() + PT_BODY,
      "content/posts/um-post/en.mdx":
        enFm()
          .replace("published: true", "published: false")
          .replace("2026-12-18", "2026-12-19")
          .replace("[dados]", "[]") + "x\n",
    });
    expect(check(root).errors).toEqual([
      'content/posts/um-post: "published" differs between PT and EN',
      'content/posts/um-post: "date" differs between PT and EN',
      'content/posts/um-post: "tags" differ between PT and EN',
    ]);
  });

  it("5. unknown tags, missing labels, duplicate ids and a missing tag list fail", () => {
    const unknown = postRoot({
      "content/posts/um-post/pt.mdx": ptFm().replace("[dados]", "[novo]") + PT_BODY,
      "content/posts/um-post/en.mdx": enFm().replace("[dados]", "[novo]") + "x\n",
    });
    expect(check(unknown).errors).toContain(
      'content/posts/um-post: unknown tag "novo" (add it to content/tags.json)',
    );
    const noList = postRoot(validPost(), false);
    expect(check(noList).errors[0]).toMatch(/^missing file content\/tags.json/);
    const badList = postRoot({
      ...validPost(),
      "content/tags.json":
        '{\n  "dados": { "pt": "Dados" },\n  "dados": { "pt": "D", "en": "D" }\n}\n',
    });
    expect(check(badList).errors).toContain('content/tags.json: duplicate tag "dados"');
  });

  it("6. a missing sourceHash prints the expected value; a stale one only warns", () => {
    const missing = postRoot({
      ...validPost(),
      "content/posts/um-post/en.mdx": enFm("", null) + "x\n",
    });
    expect(check(missing).errors).toEqual([
      `content/posts/um-post/en.mdx: sourceHash is missing or malformed; expected "${HASH}"`,
    ]);
    const stale = postRoot({
      ...validPost(),
      "content/posts/um-post/en.mdx": enFm("", "a".repeat(64)) + "x\n",
    });
    const result = check(stale);
    expect(result.errors).toEqual([]);
    expect(result.warnings[0]).toContain("translation may be stale");
  });

  it("7. images need alt text, the post folder and an existing file", () => {
    const root = postRoot({
      ...validPost(),
      "content/posts/um-post/pt.mdx": `${ptFm()}${PT_BODY}\n![](/blog/um-post/a.png)\n\n![Outra](/img/b.png)\n`,
    });
    const errors = check(root).errors.filter((e) => e.includes("image"));
    expect(errors).toEqual([
      "content/posts/um-post/pt.mdx: image /blog/um-post/a.png needs alt text",
      "content/posts/um-post/pt.mdx: image file public/blog/um-post/a.png does not exist",
      "content/posts/um-post/pt.mdx: image /img/b.png must be under /blog/um-post/ (public/blog/um-post/)",
    ]);
  });

  it("8. reports MDX syntax errors with a position", () => {
    const root = postRoot({
      ...validPost(),
      "content/posts/um-post/en.mdx": `${enFm()}Hello <Broken\n`,
    });
    expect(
      check(root).errors.some((e) => /en\.mdx: MDX does not compile \(body line \d+/.test(e)),
    ).toBe(true);
  });

  it("9. applies the email/phone denylist to posts", () => {
    const root = postRoot({
      ...validPost(),
      "content/posts/um-post/en.mdx": `${enFm()}Write to x@example.com\n`,
    });
    expect(check(root).errors).toContain(
      'content/posts/um-post/en.mdx: email address "x@example.com" must not be published',
    );
  });

  it("release mode requires a published post; drafts do not count", () => {
    const root = postRoot({
      "content/posts/um-post/pt.mdx":
        ptFm().replace("published: true", "published: false") + PT_BODY,
      "content/posts/um-post/en.mdx": enFm().replace("published: true", "published: false") + "x\n",
    });
    expect(check(root).errors).toEqual([]);
    expect(check(root, true).errors).toEqual([
      "content/posts: at least one published post is required before release",
    ]);
  });
});
