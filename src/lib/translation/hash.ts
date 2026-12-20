// Source hashes (data-model.md "Source hash", research R2). Written only by translate:stamp.
import { createHash } from "node:crypto";

export { sourceHash } from "../blog/source-hash.ts";

/** Keys sorted recursively, strings LF-normalized; arrays keep their order. */
function canonical(value: unknown): unknown {
  if (typeof value === "string") return value.replace(/\r\n?/g, "\n");
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((k) => [k, canonical((value as Record<string, unknown>)[k])]),
    );
  }
  return value;
}

/** sha256 of the canonical JSON of a parsed PT file. */
export function jsonSourceHash(value: unknown): string {
  return createHash("sha256")
    .update(JSON.stringify(canonical(value)), "utf8")
    .digest("hex");
}
