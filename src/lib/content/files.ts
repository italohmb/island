// The JSON content files and their schemas (contracts/content-schemas.md). Shared by
// `content:check` and the translation registry (Spec 003 research R4).
import type { z } from "zod";
import {
  AboutSchema,
  CvSchema,
  MessagesSchema,
  ProfileLocaleSchema,
  ProfileSharedSchema,
} from "./schemas.ts";

export type FileSpec = { path: (locale: string) => string; schema: z.ZodType; perLocale: true };
export type SharedSpec = { path: string; schema: z.ZodType; perLocale: false };

export const CONTENT_FILES: (FileSpec | SharedSpec)[] = [
  { path: (l) => `messages/${l}.json`, schema: MessagesSchema, perLocale: true },
  { path: "content/profile.json", schema: ProfileSharedSchema, perLocale: false },
  { path: (l) => `content/profile/${l}.json`, schema: ProfileLocaleSchema, perLocale: true },
  { path: (l) => `content/about/${l}.json`, schema: AboutSchema, perLocale: true },
  { path: (l) => `content/cv/${l}.json`, schema: CvSchema, perLocale: true },
];

/** The localized JSON files (one translatable item each). */
export const LOCALIZED_FILES = CONTENT_FILES.filter((f): f is FileSpec => f.perLocale);
