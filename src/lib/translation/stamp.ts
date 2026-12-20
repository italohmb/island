// translate:stamp (Spec 003 research R6, contracts/scripts.md). The only writer of sourceHash:
// the AI never types it (FR-007).
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { readPostSource } from "../blog/source.ts";
import { validateJsonTranslation, validatePostTranslation } from "../content/check.ts";
import { findItem, listItems, type ItemOptions, type ItemRef } from "./items.ts";
import { checkJsonPreservation, checkPostPreservation } from "./preserve.ts";
import { classify, ptHashOf, readJsonFile, type TranslatableItem } from "./status.ts";

export type StampOutcome = {
  path: string;
  result: "stamped" | "refused" | "skipped";
  reason?: string;
};

export function writeSidecar(
  root: string,
  metaPath: string,
  sourceHash: string,
  translationStatus: "auto" | "reviewed",
): void {
  writeFileSync(
    join(root, metaPath),
    `${JSON.stringify({ sourceHash, translationStatus }, null, 2)}\n`,
  );
}

/**
 * One-time baseline (FR-008, clarification Q3): every JSON item that has an EN file but no sidecar
 * gets one with the current PT hash, marked `reviewed`. Posts are never touched.
 */
export function baseline(root: string, options: ItemOptions = {}): StampOutcome[] {
  const out: StampOutcome[] = [];
  for (const ref of listItems(root, options).filter((i) => i.kind === "json")) {
    const metaPath = ref.metaPath!;
    if (existsSync(join(root, metaPath))) {
      out.push({ path: metaPath, result: "skipped", reason: "sidecar already exists" });
      continue;
    }
    if (!existsSync(join(root, ref.ptPath)) || !existsSync(join(root, ref.enPath))) {
      out.push({ path: metaPath, result: "skipped", reason: "PT or EN file missing" });
      continue;
    }
    readJsonFile(root, ref.enPath); // throws on invalid EN JSON
    writeSidecar(root, metaPath, ptHashOf(root, ref), "reviewed");
    out.push({ path: metaPath, result: "stamped", reason: "baseline (reviewed)" });
  }
  return out;
}

/**
 * Sets frontmatter fields by editing lines: an existing `field:` line is replaced, a missing one is
 * added (after `after` when present, else before the closing `---`). Every other byte is kept.
 */
export function setFrontmatterFields(
  text: string,
  fields: [name: string, value: string][],
  after = "translationStatus",
): string {
  const match = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  if (!match) throw new Error("no frontmatter block");
  const start = match[0].indexOf("\n") + 1;
  let lines = match[1]!.split("\n");
  for (const [name, value] of fields) {
    const re = new RegExp(`^${name}\\s*:`);
    const i = lines.findIndex((l) => re.test(l));
    if (i !== -1) {
      lines[i] = `${name}: ${value}`;
      continue;
    }
    const anchor = lines.findIndex((l) => new RegExp(`^${after}\\s*:`).test(l));
    lines =
      anchor === -1
        ? [...lines, `${name}: ${value}`]
        : [...lines.slice(0, anchor + 1), `${name}: ${value}`, ...lines.slice(anchor + 1)];
  }
  return text.slice(0, start) + lines.join("\n") + text.slice(start + match[1]!.length);
}

function writePostFields(root: string, item: ItemRef, fields: [string, string][]): void {
  const abs = join(root, item.enPath);
  writeFileSync(abs, setFrontmatterFields(readFileSync(abs, "utf8"), fields));
}

/** Schema, parity and preservation problems of an EN item, with `hash` as its future sourceHash. */
function validationProblems(root: string, item: ItemRef, hash: string): string[] {
  if (item.kind === "json") {
    const problems = validateJsonTranslation(root, item);
    if (problems.length > 0) return problems;
    return checkJsonPreservation(readJsonFile(root, item.ptPath), readJsonFile(root, item.enPath));
  }
  const problems = validatePostTranslation(
    root,
    { postsDir: item.postsDir!, slug: item.slug! },
    hash,
  );
  const pt = readPostSource(root, item.postsDir!, item.slug!, "pt")!;
  const en = readPostSource(root, item.postsDir!, item.slug!, "en")!;
  return [...problems, ...checkPostPreservation(pt, en)];
}

function stampOne(root: string, item: TranslatableItem): StampOutcome {
  const path = item.enPath;
  if (item.state === "missing") return { path, result: "refused", reason: "EN file missing" };
  if (item.state === "orphan") return { path, result: "refused", reason: "PT file missing" };
  if (item.state === "ok" && item.status === "reviewed") {
    return {
      path,
      result: "refused",
      reason: "already reviewed and up to date (PT unchanged); nothing to stamp",
    };
  }
  const hash = item.ptHash!;
  const problems = validationProblems(root, item, hash);
  if (problems.length > 0) {
    return {
      path,
      result: "refused",
      reason: `validation failed:\n    - ${problems.join("\n    - ")}`,
    };
  }
  if (item.kind === "post") {
    writePostFields(root, item, [
      ["translationStatus", "auto"],
      ["sourceHash", `"${hash}"`],
    ]);
  } else {
    writeSidecar(root, item.metaPath!, hash, "auto");
  }
  return { path, result: "stamped", reason: "auto" };
}

function markReviewed(root: string, item: TranslatableItem): StampOutcome {
  const path = item.enPath;
  if (item.state !== "ok") {
    return {
      path,
      result: "refused",
      reason: `item is ${item.state}${item.reason ? ` (${item.reason})` : ""}; only an up-to-date item can be marked reviewed`,
    };
  }
  if (item.status === "reviewed") return { path, result: "skipped", reason: "already reviewed" };
  if (item.kind === "post") writePostFields(root, item, [["translationStatus", "reviewed"]]);
  else writeSidecar(root, item.metaPath!, item.storedHash!, "reviewed");
  return { path, result: "stamped", reason: "reviewed" };
}

/**
 * Default mode: validate each EN item, then write sourceHash = hash(PT) and status `auto`.
 * `reviewed`: mark up-to-date items as reviewed without changing the hash.
 */
export function stamp(
  root: string,
  paths: string[],
  options: ItemOptions & { reviewed?: boolean } = {},
): StampOutcome[] {
  const items = listItems(root, options);
  const seen = new Set<string>();
  const out: StampOutcome[] = [];
  for (const path of paths) {
    const ref = findItem(items, path);
    if (!ref) {
      out.push({ path, result: "refused", reason: "not a translatable item" });
      continue;
    }
    if (seen.has(ref.id)) continue;
    seen.add(ref.id);
    let item: TranslatableItem | null;
    try {
      item = classify(root, ref);
    } catch (err) {
      out.push({ path: ref.enPath, result: "refused", reason: (err as Error).message });
      continue;
    }
    if (!item) {
      out.push({ path: ref.enPath, result: "refused", reason: "PT and EN files missing" });
      continue;
    }
    out.push(options.reviewed ? markReviewed(root, item) : stampOne(root, item));
  }
  return out;
}

export function formatOutcomes(outcomes: StampOutcome[]): string {
  return outcomes
    .map((o) => `${o.result.padEnd(8)}  ${o.path}${o.reason ? `  (${o.reason})` : ""}`)
    .join("\n");
}
