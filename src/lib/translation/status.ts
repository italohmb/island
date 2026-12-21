// Classifies translatable items (Spec 003 data-model.md "State rules", research R5).
// Offline and deterministic: the same files always give the same result (FR-003).
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { readPostSource } from "../blog/source.ts";
import { TranslationMetaSchema } from "../content/schemas.ts";
import { jsonSourceHash, sourceHash } from "./hash.ts";
import { listItems, type ItemOptions, type ItemRef } from "./items.ts";

export type ItemState = "missing" | "stale" | "ok" | "orphan";
export type TranslationStatus = "auto" | "reviewed";
export type StaleReason = "PT changed" | "no metadata";

/** TranslatableItem.state/status/reason (data-model.md) plus the hashes behind them. */
export type TranslatableItem = ItemRef & {
  state: ItemState;
  status: TranslationStatus | null;
  reason: StaleReason | null;
  /** Hash of the current PT; null when there is no PT. */
  ptHash: string | null;
  /** Hash stored with the EN; null when absent or invalid. */
  storedHash: string | null;
};

export type StatusResult = {
  items: TranslatableItem[];
  counts: Record<ItemState, number>;
  /** Files that could not be read or parsed (the CLI exits 1). */
  errors: string[];
};

const HASH_RE = /^[a-f0-9]{64}$/;

export function readJsonFile(root: string, rel: string): unknown {
  return JSON.parse(readFileSync(join(root, rel), "utf8"));
}

/** Hash of the current PT source of an item; throws when the PT cannot be read. */
export function ptHashOf(root: string, ref: ItemRef): string {
  if (ref.kind === "json") return jsonSourceHash(readJsonFile(root, ref.ptPath));
  const pt = readPostSource(root, ref.postsDir!, ref.slug!, "pt");
  if (!pt) throw new Error(`${ref.ptPath}: file not found`);
  if (typeof pt.data.title !== "string" || typeof pt.data.summary !== "string") {
    throw new Error(`${ref.ptPath}: title and summary are required to compute the source hash`);
  }
  return sourceHash({ title: pt.data.title, summary: pt.data.summary, body: pt.body });
}

export type StoredMeta = {
  status: TranslationStatus | null;
  sourceHash: string | null;
  /** Why the metadata is absent or invalid; null when valid. */
  problem: string | null;
};

/** Reads the EN metadata: post frontmatter or JSON sidecar. Assumes the EN file exists. */
export function readMeta(root: string, ref: ItemRef): StoredMeta {
  if (ref.kind === "post") {
    const en = readPostSource(root, ref.postsDir!, ref.slug!, "en");
    const data = en?.data ?? {};
    const status =
      data.translationStatus === "auto" || data.translationStatus === "reviewed"
        ? data.translationStatus
        : null;
    const hash =
      typeof data.sourceHash === "string" && HASH_RE.test(data.sourceHash) ? data.sourceHash : null;
    const problem = !status
      ? 'translationStatus must be "auto" or "reviewed"'
      : !hash
        ? "sourceHash is missing or malformed"
        : null;
    return { status, sourceHash: hash, problem };
  }
  const metaPath = ref.metaPath!;
  if (!existsSync(join(root, metaPath))) {
    return { status: null, sourceHash: null, problem: `missing ${metaPath}` };
  }
  let raw: unknown;
  try {
    raw = readJsonFile(root, metaPath);
  } catch (err) {
    return { status: null, sourceHash: null, problem: `invalid JSON (${(err as Error).message})` };
  }
  const parsed = TranslationMetaSchema.safeParse(raw);
  if (!parsed.success) {
    const r = (raw ?? {}) as Record<string, unknown>;
    return {
      status:
        r.translationStatus === "auto" || r.translationStatus === "reviewed"
          ? r.translationStatus
          : null,
      sourceHash: null,
      problem: parsed.error.issues
        .map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`)
        .join("; "),
    };
  }
  return { ...parsed.data, status: parsed.data.translationStatus, problem: null };
}

/** Classifies one item; `null` when neither PT nor EN exists (nothing to translate). */
export function classify(root: string, ref: ItemRef): TranslatableItem | null {
  const hasPt = existsSync(join(root, ref.ptPath));
  const hasEn = existsSync(join(root, ref.enPath));
  if (!hasPt && !hasEn) return null;
  const base = { ...ref, status: null, reason: null, ptHash: null, storedHash: null };
  if (!hasEn) return { ...base, state: "missing", ptHash: ptHashOf(root, ref) };
  const meta = readMeta(root, ref);
  const known = { ...base, status: meta.status, storedHash: meta.sourceHash };
  if (!hasPt) return { ...known, state: "orphan" };
  const ptHash = ptHashOf(root, ref);
  if (meta.problem || !meta.sourceHash) {
    return { ...known, ptHash, state: "stale", reason: "no metadata" };
  }
  if (meta.sourceHash !== ptHash) return { ...known, ptHash, state: "stale", reason: "PT changed" };
  return { ...known, ptHash, state: "ok" };
}

export function getStatus(root: string, options: ItemOptions = {}): StatusResult {
  const items: TranslatableItem[] = [];
  const errors: string[] = [];
  for (const ref of listItems(root, options)) {
    try {
      const item = classify(root, ref);
      if (item) items.push(item);
    } catch (err) {
      errors.push((err as Error).message);
    }
  }
  const counts: Record<ItemState, number> = { missing: 0, stale: 0, ok: 0, orphan: 0 };
  for (const item of items) counts[item.state] += 1;
  return { items, counts, errors };
}

export function isPending(item: TranslatableItem): boolean {
  return item.state !== "ok";
}

function summary(result: StatusResult): string {
  const { counts } = result;
  return `${result.items.length} items: ${counts.missing} missing, ${counts.stale} stale, ${counts.ok} ok, ${counts.orphan} orphan`;
}

/** Table output of `translate:status` (contracts/scripts.md). */
export function formatStatusTable(result: StatusResult): string {
  const rows = result.items.map((i) => [
    i.state,
    i.status ?? "-",
    i.kind,
    i.state === "orphan" ? i.enPath : i.ptPath,
    i.reason ? `(${i.reason})` : "",
  ]);
  const head = ["STATE", "STATUS", "KIND", "PATH", ""];
  const widths = head.map((h, c) => Math.max(h.length, ...rows.map((r) => r[c]!.length)));
  const line = (r: string[]) =>
    r
      .map((cell, c) => (c === r.length - 1 ? cell : cell.padEnd(widths[c]!)))
      .join("  ")
      .trimEnd();
  return [line(head), ...rows.map(line), summary(result)].join("\n");
}

/** JSON output of `translate:status --json`. */
export function statusToJson(result: StatusResult) {
  return {
    items: result.items.map((i) => ({
      id: i.id,
      kind: i.kind,
      ptPath: i.ptPath,
      enPath: i.enPath,
      metaPath: i.metaPath,
      state: i.state,
      status: i.status,
      reason: i.reason,
      storedHash: i.storedHash,
    })),
    counts: result.counts,
    errors: result.errors,
  };
}

/** `--ci` annotations and exit code (contracts/scripts.md). */
export function ciReport(result: StatusResult): { lines: string[]; exitCode: number } {
  const lines: string[] = [];
  let failed = result.errors.length > 0;
  for (const e of result.errors) lines.push(`::error::${e}`);
  for (const i of result.items) {
    if (i.state === "missing") {
      failed = true;
      lines.push(`::error file=${i.ptPath}::translation is missing (no ${i.enPath})`);
    } else if (i.state === "orphan") {
      failed = true;
      lines.push(`::error file=${i.enPath}::translation has no PT source (${i.ptPath})`);
    } else if (i.state === "stale") {
      lines.push(`::warning file=${i.enPath}::translation is stale (${i.reason})`);
    }
  }
  lines.push(summary(result));
  return { lines, exitCode: failed ? 1 : 0 };
}

export const STATUS_USAGE = "usage: npm run translate:status [-- --ci | --json]";

/** Parses the translate:status CLI arguments. Unknown arguments are an error, never ignored. */
export function parseStatusArgs(
  args: string[],
): { ok: true; ci: boolean; json: boolean } | { ok: false; message: string } {
  const unknown = args.filter((a) => a !== "--ci" && a !== "--json");
  if (unknown.length > 0) {
    return { ok: false, message: `unknown argument: ${unknown.join(", ")}\n${STATUS_USAGE}` };
  }
  return { ok: true, ci: args.includes("--ci"), json: args.includes("--json") };
}
