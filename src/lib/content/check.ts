// Content validation used by `npm run content:check` and the build (contracts/content-schemas.md).
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { compileSync } from "@mdx-js/mdx";
import remarkGfm from "remark-gfm";
import type { z } from "zod";
import { postsDir as defaultPostsDir } from "../blog/env.ts";
import { sourceHash } from "../blog/source-hash.ts";
import { listPostFolders, readPostSource, type PostSource } from "../blog/source.ts";
import { listItems } from "../translation/items.ts";
import { ptHashOf, readMeta } from "../translation/status.ts";
import { CONTENT_FILES, LOCALIZED_FILES } from "./files.ts";
import {
  CvSchema,
  KEBAB_RE,
  PostFrontmatterEnSchema,
  PostFrontmatterPtSchema,
  TagsSchema,
  type Cv,
  type Tags,
} from "./schemas.ts";

const LOCALES = ["pt", "en"] as const;

export { CONTENT_FILES } from "./files.ts";

/** Only this address may be published (FR-022). */
export const ALLOWED_EMAILS = ["contato@italohmb.dev"];
const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const PHONE_RES = [
  /\+\d{1,3}\s*\(?\d{2,3}\)?\s*\d{4,5}[\s-]?\d{4}/,
  /\(\d{2}\)\s*9?\d{4}[\s-]?\d{4}/,
];

export type CheckOptions = {
  release?: boolean;
  /** Posts folder relative to `root` (default: ISLAND_POSTS_DIR or content/posts). */
  postsDir?: string;
};

export type CheckResult = { errors: string[]; warnings: string[] };

function formatPath(path: PropertyKey[]): string {
  return path
    .map((p, i) => (typeof p === "number" ? `[${p}]` : i === 0 ? String(p) : `.${String(p)}`))
    .join("");
}

function flattenKeys(obj: unknown, prefix = ""): Map<string, string> {
  const out = new Map<string, string>();
  if (obj && typeof obj === "object") {
    for (const [k, v] of Object.entries(obj)) {
      const key = prefix ? `${prefix}.${k}` : k;
      if (typeof v === "string") out.set(key, v);
      else for (const [kk, vv] of flattenKeys(v, key)) out.set(kk, vv);
    }
  }
  return out;
}

function placeholders(message: string): string {
  return [...message.matchAll(/\{(\w+)/g)]
    .map((m) => m[1])
    .sort()
    .join(",");
}

function compareCount(errors: string[], label: string, en: number, pt: number) {
  if (en !== pt) errors.push(`content/cv/en.json: ${label} has ${en} items, PT has ${pt}`);
}

function cvParity(errors: string[], pt: Cv, en: Cv) {
  compareCount(errors, "experience", en.experience.length, pt.experience.length);
  pt.experience.forEach((exp, i) => {
    const other = en.experience[i];
    if (other) {
      compareCount(
        errors,
        `experience[${i}].highlights`,
        other.highlights.length,
        exp.highlights.length,
      );
    }
  });
  compareCount(errors, "education", en.education.length, pt.education.length);
  compareCount(errors, "skills", en.skills.length, pt.skills.length);
  compareCount(errors, "languages", en.languages.length, pt.languages.length);
}

function messagesParity(errors: string[], ptMessages: unknown, enMessages: unknown) {
  const pt = flattenKeys(ptMessages);
  const en = flattenKeys(enMessages);
  for (const [key, value] of pt) {
    const other = en.get(key);
    if (other === undefined) errors.push(`messages/en.json: missing key ${key}`);
    else if (placeholders(value) !== placeholders(other)) {
      errors.push(`messages/en.json: placeholders of ${key} differ from PT`);
    }
  }
  for (const key of en.keys()) {
    if (!pt.has(key)) errors.push(`messages/en.json: extra key ${key} (not in PT)`);
  }
}

/** Returns a list of human-readable errors; empty means valid. */
export function checkContent(root: string, options: CheckOptions = {}): string[] {
  return checkContentDetailed(root, options).errors;
}

/** Errors fail the check; warnings (stale translations) are only reported. */
export function checkContentDetailed(root: string, options: CheckOptions = {}): CheckResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const parsed = new Map<string, unknown>();
  const placeholderFiles: string[] = [];

  const readJson = (rel: string): unknown => {
    try {
      return JSON.parse(readFileSync(join(root, rel), "utf8"));
    } catch (err) {
      errors.push(`${rel}: invalid JSON (${(err as Error).message})`);
      return undefined;
    }
  };

  const validate = (rel: string, schema: z.ZodType) => {
    const raw = readFileSync(join(root, rel), "utf8");
    for (const match of raw.matchAll(EMAIL_RE)) {
      if (!ALLOWED_EMAILS.includes(match[0].toLowerCase())) {
        errors.push(`${rel}: email address "${match[0]}" must not be published`);
      }
    }
    if (PHONE_RES.some((re) => re.test(raw))) {
      errors.push(`${rel}: looks like a phone number; phone numbers must not be published`);
    }
    const data = readJson(rel);
    if (data === undefined) return;
    const result = schema.safeParse(data);
    if (!result.success) {
      for (const issue of result.error.issues) {
        errors.push(`${rel}: ${formatPath(issue.path) || "(root)"}: ${issue.message}`);
      }
      return;
    }
    parsed.set(rel, result.data);
    const value = result.data as { placeholder?: boolean };
    if (value && typeof value === "object" && value.placeholder === true)
      placeholderFiles.push(rel);
  };

  for (const spec of CONTENT_FILES) {
    if (!spec.perLocale) {
      if (!existsSync(join(root, spec.path))) errors.push(`missing file ${spec.path}`);
      else validate(spec.path, spec.schema);
      continue;
    }
    const ptPath = spec.path("pt");
    if (!existsSync(join(root, ptPath))) {
      errors.push(`missing file ${ptPath}`);
      continue;
    }
    validate(ptPath, spec.schema);
    for (const locale of LOCALES.filter((l) => l !== "pt")) {
      const otherPath = spec.path(locale);
      if (!existsSync(join(root, otherPath))) {
        errors.push(`missing ${locale.toUpperCase()} counterpart for ${ptPath}`);
      } else {
        validate(otherPath, spec.schema);
      }
    }
  }

  const ptMessages = parsed.get("messages/pt.json");
  const enMessages = parsed.get("messages/en.json");
  if (ptMessages && enMessages) messagesParity(errors, ptMessages, enMessages);

  const ptCv = parsed.get("content/cv/pt.json") as Cv | undefined;
  const enCv = parsed.get("content/cv/en.json") as Cv | undefined;
  if (ptCv && enCv) cvParity(errors, ptCv, enCv);
  checkJsonTranslations(root, errors, warnings);

  if (options.release && placeholderFiles.length > 0) {
    errors.push(
      `placeholder content must be replaced before release: ${placeholderFiles.join(", ")}`,
    );
  }

  const posts = checkPosts(root, options.postsDir ?? defaultPostsDir(), errors, warnings);
  if (options.release && posts.published === 0) {
    errors.push(`${posts.dir}: at least one published post is required before release`);
  }
  return { errors, warnings };
}

// ---- Translation metadata of JSON items (Spec 003 research R10) ----

function checkJsonTranslations(root: string, errors: string[], warnings: string[]) {
  for (const ref of listItems(root).filter((i) => i.kind === "json")) {
    const metaPath = ref.metaPath!;
    const hasEn = existsSync(join(root, ref.enPath));
    const hasMeta = existsSync(join(root, metaPath));
    if (!hasEn) {
      if (hasMeta) errors.push(`${metaPath}: sidecar without ${ref.enPath}`);
      continue;
    }
    if (!hasMeta) {
      errors.push(
        `${metaPath}: missing translation metadata (run npm run translate:stamp -- ${ref.enPath})`,
      );
      continue;
    }
    const meta = readMeta(root, ref);
    if (meta.problem) {
      errors.push(`${metaPath}: ${meta.problem}`);
      continue;
    }
    let ptHash: string;
    try {
      ptHash = ptHashOf(root, ref);
    } catch {
      continue; // missing or invalid PT is reported above
    }
    if (meta.sourceHash !== ptHash) {
      warnings.push(
        `${ref.enPath}: translation may be stale (PT changed since ${metaPath} was stamped)`,
      );
    }
  }
}

// ---- Blog posts and tags (Spec 002, contracts/content-schemas.md "Validation") ----

function scanDenylist(errors: string[], file: string, raw: string) {
  for (const match of raw.matchAll(EMAIL_RE)) {
    if (!ALLOWED_EMAILS.includes(match[0].toLowerCase())) {
      errors.push(`${file}: email address "${match[0]}" must not be published`);
    }
  }
  if (PHONE_RES.some((re) => re.test(raw))) {
    errors.push(`${file}: looks like a phone number; phone numbers must not be published`);
  }
}

function readTags(root: string, file: string, errors: string[]): Tags | null {
  const abs = join(root, file);
  if (!existsSync(abs)) {
    errors.push(`missing file ${file} (the central tag list is required when posts exist)`);
    return null;
  }
  const raw = readFileSync(abs, "utf8");
  const keys = [...raw.matchAll(/^ {2}"([^"]+)"\s*:/gm)].map((m) => m[1]);
  for (const key of new Set(keys)) {
    if (keys.filter((k) => k === key).length > 1) errors.push(`${file}: duplicate tag "${key}"`);
  }
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch (err) {
    errors.push(`${file}: invalid JSON (${(err as Error).message})`);
    return null;
  }
  const result = TagsSchema.safeParse(data);
  if (!result.success) {
    for (const issue of result.error.issues) {
      errors.push(`${file}: ${formatPath(issue.path) || "(root)"}: ${issue.message}`);
    }
    return null;
  }
  return result.data;
}

const MD_IMAGE_RE = /!\[([^\]]*)\]\(\s*([^)\s]+)[^)]*\)/g;
const JSX_IMG_RE = /<img\b([^>]*)>/g;

function checkImages(root: string, source: PostSource, slug: string, errors: string[]) {
  const images: { alt: string; src: string }[] = [];
  for (const m of source.body.matchAll(MD_IMAGE_RE))
    images.push({ alt: m[1] ?? "", src: m[2] ?? "" });
  for (const m of source.body.matchAll(JSX_IMG_RE)) {
    const attrs = m[1] ?? "";
    images.push({
      alt: /\balt="([^"]*)"/.exec(attrs)?.[1] ?? "",
      src: /\bsrc="([^"]*)"/.exec(attrs)?.[1] ?? "",
    });
  }
  for (const { alt, src } of images) {
    if (!alt.trim()) errors.push(`${source.file}: image ${src || "(no src)"} needs alt text`);
    if (!src.startsWith(`/blog/${slug}/`)) {
      errors.push(
        `${source.file}: image ${src} must be under /blog/${slug}/ (public/blog/${slug}/)`,
      );
    } else if (!existsSync(join(root, "public", src))) {
      errors.push(`${source.file}: image file public${src} does not exist`);
    }
  }
}

function checkMdx(source: PostSource, errors: string[]) {
  try {
    compileSync(source.body, { remarkPlugins: [remarkGfm] });
  } catch (err) {
    const e = err as { message?: string; line?: number; column?: number; reason?: string };
    // The body starts after the frontmatter; positions are relative to the body.
    const where = e.line ? ` (body line ${e.line}, column ${e.column ?? 0})` : "";
    errors.push(`${source.file}: MDX does not compile${where}: ${e.reason ?? e.message}`);
  }
}

function sameSet(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((x) => b.includes(x));
}

/** Validates every post folder; returns how many posts are published. */
function checkPosts(
  root: string,
  dir: string,
  errors: string[],
  warnings: string[],
): { dir: string; published: number } {
  const folders = listPostFolders(root, dir);
  if (folders.length === 0) return { dir, published: 0 };
  const tagsPath = join(dirname(dir), "tags.json");
  const tags = readTags(root, tagsPath, errors);
  let published = 0;

  for (const slug of folders) {
    const where = `${dir}/${slug}`;
    if (!KEBAB_RE.test(slug)) {
      errors.push(`${where}: folder name must be a lowercase kebab-case slug`);
      continue;
    }
    let pt: PostSource | null = null;
    let en: PostSource | null = null;
    try {
      pt = readPostSource(root, dir, slug, "pt");
      en = readPostSource(root, dir, slug, "en");
    } catch (err) {
      errors.push(`${where}: invalid frontmatter (${(err as Error).message})`);
      continue;
    }
    if (!pt || !en) {
      errors.push(`${where}: missing ${pt ? "en" : "pt"}.mdx (every post needs PT and EN)`);
      continue;
    }
    for (const source of [pt, en]) {
      scanDenylist(errors, source.file, readFileSync(join(root, source.file), "utf8"));
      checkImages(root, source, slug, errors);
      checkMdx(source, errors);
    }

    const ptResult = PostFrontmatterPtSchema.safeParse(pt.data);
    const expectedHash =
      typeof pt.data.title === "string" && typeof pt.data.summary === "string"
        ? sourceHash({ title: pt.data.title, summary: pt.data.summary, body: pt.body })
        : null;
    if (
      expectedHash &&
      (typeof en.data.sourceHash !== "string" || !/^[a-f0-9]{64}$/.test(en.data.sourceHash))
    ) {
      errors.push(`${en.file}: sourceHash is missing or malformed; expected "${expectedHash}"`);
    }
    const enResult = PostFrontmatterEnSchema.safeParse(en.data);
    for (const [file, result] of [
      [pt.file, ptResult],
      [en.file, enResult],
    ] as const) {
      if (!result.success) {
        for (const issue of result.error.issues) {
          if (file === en.file && issue.path[0] === "sourceHash") continue; // reported above
          errors.push(`${file}: ${formatPath(issue.path) || "(root)"}: ${issue.message}`);
        }
      }
    }
    if (!ptResult.success || !enResult.success) continue;
    const p = ptResult.data;
    const e = enResult.data;

    if (p.published !== e.published) {
      errors.push(`${where}: "published" differs between PT and EN`);
    }
    if (p.date !== e.date) errors.push(`${where}: "date" differs between PT and EN`);
    if (!sameSet(p.tags, e.tags)) errors.push(`${where}: "tags" differ between PT and EN`);
    if (tags) {
      for (const id of new Set([...p.tags, ...e.tags])) {
        if (!tags[id]) errors.push(`${where}: unknown tag "${id}" (add it to ${tagsPath})`);
      }
    }
    if (expectedHash && e.sourceHash !== expectedHash) {
      warnings.push(
        `${en.file}: translation may be stale (PT changed); new sourceHash "${expectedHash}"`,
      );
    }
    if (p.published && p.published === e.published) published += 1;
  }
  return { dir, published };
}

// ---- Per-item validation for translate:stamp (Spec 003 research R6, tasks.md T019) ----

function parseJson(root: string, rel: string, errors: string[]): unknown {
  try {
    return JSON.parse(readFileSync(join(root, rel), "utf8"));
  } catch (err) {
    errors.push(`${rel}: invalid JSON (${(err as Error).message})`);
    return undefined;
  }
}

/**
 * Validates one EN JSON file against its schema, the denylist and the cross-file parity rules
 * (message keys and placeholders, CV structure). Empty means valid.
 */
export function validateJsonTranslation(
  root: string,
  item: { ptPath: string; enPath: string },
): string[] {
  const errors: string[] = [];
  const spec = LOCALIZED_FILES.find((f) => f.path("en") === item.enPath);
  if (!spec) return [`${item.enPath}: not a localized content file`];
  scanDenylist(errors, item.enPath, readFileSync(join(root, item.enPath), "utf8"));
  const en = parseJson(root, item.enPath, errors);
  const pt = parseJson(root, item.ptPath, errors);
  if (en === undefined || pt === undefined) return errors;
  const result = spec.schema.safeParse(en);
  if (!result.success) {
    for (const issue of result.error.issues) {
      errors.push(`${item.enPath}: ${formatPath(issue.path) || "(root)"}: ${issue.message}`);
    }
    return errors;
  }
  if (item.enPath === "messages/en.json") messagesParity(errors, pt, en);
  if (item.enPath === "content/cv/en.json") {
    const ptCv = CvSchema.safeParse(pt);
    if (ptCv.success) cvParity(errors, ptCv.data, result.data as Cv);
  }
  return errors;
}

/**
 * Validates one EN post as the stamp will write it, with `sourceHash` set to the given hash and
 * `translationStatus: auto` (so a new EN post without a hash, or with the `source` status copied
 * from the PT, can pass): frontmatter schema, denylist, images and MDX compile. Empty means valid.
 */
export function validatePostTranslation(
  root: string,
  item: { postsDir: string; slug: string },
  hash: string,
): string[] {
  const errors: string[] = [];
  const en = readPostSource(root, item.postsDir, item.slug, "en");
  if (!en) return [`${item.postsDir}/${item.slug}/en.mdx: file not found`];
  const result = PostFrontmatterEnSchema.safeParse({
    ...en.data,
    translationStatus: "auto",
    sourceHash: hash,
  });
  if (!result.success) {
    for (const issue of result.error.issues) {
      errors.push(`${en.file}: ${formatPath(issue.path) || "(root)"}: ${issue.message}`);
    }
  }
  scanDenylist(errors, en.file, readFileSync(join(root, en.file), "utf8"));
  checkImages(root, en, item.slug, errors);
  checkMdx(en, errors);
  return errors;
}
