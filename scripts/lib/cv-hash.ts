// Hash of everything that defines a CV PDF (data-model.md CV PDF record, FR-027).
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

export const CV_LOCALES = ["pt", "en"] as const;
export type CvLocale = (typeof CV_LOCALES)[number];

export const HASH_FILE = "public/cv-pdf.hash.json";
export const pdfPath = (locale: CvLocale) => `public/cv-${locale}.pdf`;

/**
 * Files and folders whose content defines the PDF of a locale. `file.json#key` hashes only that
 * top-level key, so UI texts outside the CV (e.g. `nav`) do not make the PDF stale.
 */
export function cvInputs(locale: CvLocale): string[] {
  return [
    `content/cv/${locale}.json`,
    "content/profile.json",
    `content/profile/${locale}.json`,
    `messages/${locale}.json#cv`,
    "src/app/[locale]/about/page.tsx",
    "src/components/cv",
    "src/styles/print.css",
    "src/styles/fonts.ts",
    "src/styles/globals.css",
    "scripts/generate-cv-pdf.ts",
  ];
}

function listFiles(root: string, rel: string): string[] {
  if (rel.includes("#")) return [rel];
  const abs = join(root, rel);
  if (!existsSync(abs)) return [rel];
  if (!statSync(abs).isDirectory()) return [rel];
  return readdirSync(abs)
    .flatMap((name) => listFiles(root, join(rel, name)))
    .map((p) => relative(root, join(root, p)));
}

/** Content of an input; `file.json#key` is the JSON of that key, a missing input is "<missing>". */
function readInput(root: string, input: string): string | Buffer {
  const [file = input, key] = input.split("#");
  const abs = join(root, file);
  if (!existsSync(abs)) return "<missing>";
  if (key === undefined) return readFileSync(abs);
  const value = (JSON.parse(readFileSync(abs, "utf8")) as Record<string, unknown>)[key];
  return value === undefined ? "<missing>" : JSON.stringify(value);
}

/** SHA-256 over sorted (path, content) pairs; a missing input hashes as "<missing>". */
export function hashInputs(root: string, inputs: string[]): string {
  const files = [...new Set(inputs.flatMap((i) => listFiles(root, i)))].sort();
  const hash = createHash("sha256");
  for (const file of files) {
    hash.update(file.split("\\").join("/"));
    hash.update("\0");
    hash.update(readInput(root, file));
    hash.update("\0");
  }
  return hash.digest("hex");
}

export function computeCvHashes(root: string): Record<CvLocale, string> {
  return { pt: hashInputs(root, cvInputs("pt")), en: hashInputs(root, cvInputs("en")) };
}

/** Locales whose PDF is missing or whose input hash differs from the record (Spec 003 R9). */
export function staleLocales(root: string): CvLocale[] {
  let recorded: Partial<Record<CvLocale, string>> = {};
  try {
    recorded = JSON.parse(readFileSync(join(root, HASH_FILE), "utf8"));
  } catch {
    return [...CV_LOCALES];
  }
  const current = computeCvHashes(root);
  return CV_LOCALES.filter(
    (l) => !existsSync(join(root, pdfPath(l))) || recorded[l] !== current[l],
  );
}

/** Problems that make the PDFs stale; empty means fresh. */
export function checkCvPdfs(root: string): string[] {
  const problems: string[] = [];
  let recorded: Partial<Record<CvLocale, string>> = {};
  try {
    recorded = JSON.parse(readFileSync(join(root, HASH_FILE), "utf8"));
  } catch {
    problems.push(`${HASH_FILE} is missing or invalid`);
  }
  const current = computeCvHashes(root);
  for (const locale of CV_LOCALES) {
    if (!existsSync(join(root, pdfPath(locale)))) {
      problems.push(`${locale.toUpperCase()}: ${pdfPath(locale)} is missing`);
    } else if (recorded[locale] !== current[locale]) {
      problems.push(
        `${locale.toUpperCase()}: ${pdfPath(locale)} is out of date with its CV inputs`,
      );
    }
  }
  return problems;
}
