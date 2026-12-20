// Single definition of every content schema (contracts/content-schemas.md).
// Imported by the app loaders and by scripts/check-content.ts, so it must only use
// relative imports and erasable TypeScript syntax.
import { z } from "zod";

const text = z.string().trim().min(1, "must not be empty");
const yearMonth = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "must be YYYY-MM");

export type Messages = { [key: string]: string | Messages };
export const MessagesSchema: z.ZodType<Messages> = z.lazy(() =>
  z.record(z.string(), z.union([text, MessagesSchema])),
);

// Strict objects: unknown keys (e.g. a "phone" field) are rejected (FR-022).
export const ProfileSharedSchema = z.strictObject({
  name: text,
  links: z
    .array(
      z.strictObject({
        kind: z.enum(["email", "linkedin", "github", "website"]),
        url: z.url(),
        label: text,
      }),
    )
    .min(1),
});

export const ProfileLocaleSchema = z.strictObject({
  role: text,
  location: text,
  intro: text,
  placeholder: z.boolean(),
});

export const AboutSchema = z.strictObject({
  paragraphs: z.array(text).min(1),
  placeholder: z.boolean(),
});

const HighlightSchema = z.strictObject({
  title: text.optional(),
  period: text.optional(),
  text,
});

const ExperienceSchema = z
  .strictObject({
    organization: text,
    role: text,
    start: yearMonth,
    end: yearMonth.nullable(),
    location: text.optional(),
    volunteer: z.boolean().default(false),
    highlights: z.array(HighlightSchema).min(1),
  })
  .refine((e) => e.end === null || e.start <= e.end, {
    message: "start must not be after end",
    path: ["end"],
  });

export const CvSchema = z.strictObject({
  summary: text,
  experience: z.array(ExperienceSchema).min(1),
  education: z
    .array(
      z.strictObject({
        institution: text,
        degree: text,
        kind: z.enum(["degree", "certification"]),
        year: text,
        details: text.optional(),
      }),
    )
    .min(1),
  skills: z.array(z.strictObject({ group: text, items: z.array(text).min(1) })).min(1),
  languages: z.array(z.strictObject({ language: text, proficiency: text })).min(1),
});

// ---- Blog (Spec 002, contracts/content-schemas.md, data-model.md) ----

/** Slugs and tag identifiers: lowercase kebab-case ASCII. */
export const KEBAB_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const kebab = z.string().regex(KEBAB_RE, "must be lowercase kebab-case (a-z, 0-9, -)");

/** data-model.md Tag.identifier (record key), Tag.pt, Tag.en. */
export const TagsSchema = z.record(kebab, z.strictObject({ pt: text, en: text }));

function toIsoDate(value: unknown): unknown {
  // YAML turns an unquoted 2026-12-18 into a Date at midnight UTC.
  if (value instanceof Date && !Number.isNaN(value.getTime()))
    return value.toISOString().slice(0, 10);
  return value;
}

const isoDate = z.preprocess(
  toIsoDate,
  z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "must be YYYY-MM-DD")
    .refine((d) => {
      const parsed = new Date(`${d}T00:00:00Z`);
      return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === d;
    }, "must be a real calendar date"),
);

const postCommon = {
  title: text,
  date: isoDate,
  summary: text.max(200, "must be at most 200 characters").refine((s) => !/[\r\n]/.test(s), {
    message: "must be a single line",
  }),
  tags: z
    .array(kebab)
    .refine((t) => new Set(t).size === t.length, { message: "must not repeat a tag" }),
  published: z.boolean(),
  audioUrl: z
    .union([z.url({ protocol: /^https$/ }), z.string().regex(/^\/\S+$/)], {
      message: "must be an https URL or a site path",
    })
    .optional(),
};

/** PT version: the source (data-model.md Post version.*). */
export const PostFrontmatterPtSchema = z.strictObject({
  ...postCommon,
  translationStatus: z.literal("source", { message: 'must be "source" in the PT version' }),
});

// Translation metadata fields, shared by EN posts and JSON sidecars (Spec 003 data-model.md
// PostTranslationFields.* and TranslationMeta.*).
const translationStatus = z.enum(["auto", "reviewed"], {
  message: 'must be "auto" or "reviewed" in the EN version',
});
const sourceHashField = z.string().regex(/^[a-f0-9]{64}$/, "must be 64 lowercase hex characters");

/** EN version: a translation with its source hash (data-model.md Post version.sourceHash). */
export const PostFrontmatterEnSchema = z.strictObject({
  ...postCommon,
  translationStatus,
  sourceHash: sourceHashField,
});

/** Sidecar `…/en.meta.json` of a JSON item (Spec 003 data-model.md TranslationMeta). */
export const TranslationMetaSchema = z.strictObject({
  sourceHash: sourceHashField,
  translationStatus,
});

export type Tags = z.infer<typeof TagsSchema>;
export type PostFrontmatterPt = z.infer<typeof PostFrontmatterPtSchema>;
export type PostFrontmatterEn = z.infer<typeof PostFrontmatterEnSchema>;
export type TranslationMeta = z.infer<typeof TranslationMetaSchema>;

export type ProfileShared = z.infer<typeof ProfileSharedSchema>;
export type ProfileLocale = z.infer<typeof ProfileLocaleSchema>;
export type About = z.infer<typeof AboutSchema>;
export type Cv = z.infer<typeof CvSchema>;
