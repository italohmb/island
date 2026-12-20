import { describe, expect, it } from "vitest";
import {
  TranslationMetaSchema,
  PostFrontmatterEnSchema,
  PostFrontmatterPtSchema,
  TagsSchema,
} from "../../src/lib/content/schemas.ts";

const pt = {
  title: "Título",
  date: "2026-12-18",
  summary: "Resumo de uma linha.",
  tags: ["dados"],
  published: true,
  translationStatus: "source",
};
const en = { ...pt, title: "Title", translationStatus: "reviewed", sourceHash: "a".repeat(64) };

describe("post frontmatter schemas (data-model.md Post version)", () => {
  it("accepts valid PT and EN", () => {
    expect(PostFrontmatterPtSchema.safeParse(pt).success).toBe(true);
    expect(PostFrontmatterEnSchema.safeParse(en).success).toBe(true);
  });

  it("normalizes a YAML Date to YYYY-MM-DD", () => {
    const r = PostFrontmatterPtSchema.parse({ ...pt, date: new Date("2026-12-18T00:00:00Z") });
    expect(r.date).toBe("2026-12-18");
  });

  it.each([
    ["unknown key", { ...pt, autor: "x" }],
    ["impossible date", { ...pt, date: "2026-02-30" }],
    ["summary over 200 chars", { ...pt, summary: "x".repeat(201) }],
    ["multi-line summary", { ...pt, summary: "a\nb" }],
    ["PT not source", { ...pt, translationStatus: "reviewed" }],
    ["bad tag id", { ...pt, tags: ["Dados"] }],
    ["repeated tag", { ...pt, tags: ["dados", "dados"] }],
    ["http audio", { ...pt, audioUrl: "http://x.dev/a.mp3" }],
    ["empty title", { ...pt, title: " " }],
  ])("rejects PT with %s", (_label, data) => {
    expect(PostFrontmatterPtSchema.safeParse(data).success).toBe(false);
  });

  it.each([
    ["EN marked source", { ...en, translationStatus: "source" }],
    ["missing sourceHash", { ...en, sourceHash: undefined }],
    ["malformed sourceHash", { ...en, sourceHash: "ABC" }],
  ])("rejects EN with %s", (_label, data) => {
    expect(PostFrontmatterEnSchema.safeParse(data).success).toBe(false);
  });

  it("accepts an https audioUrl or a site path", () => {
    expect(
      PostFrontmatterPtSchema.safeParse({ ...pt, audioUrl: "https://x.dev/a.mp3" }).success,
    ).toBe(true);
    expect(PostFrontmatterPtSchema.safeParse({ ...pt, audioUrl: "/audio/a.mp3" }).success).toBe(
      true,
    );
  });
});

describe("tags schema (data-model.md Tag)", () => {
  it("requires kebab-case ids and both labels", () => {
    expect(TagsSchema.safeParse({ dados: { pt: "Dados", en: "Data" } }).success).toBe(true);
    expect(TagsSchema.safeParse({ Dados: { pt: "Dados", en: "Data" } }).success).toBe(false);
    expect(TagsSchema.safeParse({ dados: { pt: "Dados" } }).success).toBe(false);
  });
});

describe("translation sidecar schema (Spec 003 data-model.md TranslationMeta)", () => {
  const hash = "a".repeat(64);
  it("accepts a valid sidecar", () => {
    expect(
      TranslationMetaSchema.safeParse({ sourceHash: hash, translationStatus: "auto" }).success,
    ).toBe(true);
    expect(
      TranslationMetaSchema.safeParse({ sourceHash: hash, translationStatus: "reviewed" }).success,
    ).toBe(true);
  });
  it("rejects extra keys, bad hashes and bad statuses", () => {
    expect(
      TranslationMetaSchema.safeParse({ sourceHash: hash, translationStatus: "auto", x: 1 })
        .success,
    ).toBe(false);
    expect(
      TranslationMetaSchema.safeParse({ sourceHash: "ABC", translationStatus: "auto" }).success,
    ).toBe(false);
    expect(
      TranslationMetaSchema.safeParse({ sourceHash: hash, translationStatus: "source" }).success,
    ).toBe(false);
    expect(TranslationMetaSchema.safeParse({ translationStatus: "auto" }).success).toBe(false);
  });
});
