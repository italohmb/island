// Deterministic preservation check (Spec 003 research R7, data-model.md "Preservation profile"):
// what must stay identical between PT and EN before an item can be stamped (FR-013, SC-004).
import remarkGfm from "remark-gfm";
import remarkMdx from "remark-mdx";
import remarkParse from "remark-parse";
import { unified } from "unified";

/** JSX attributes that carry text and may be translated. */
const TEXT_ATTRIBUTES = new Set(["alt", "title", "label", "caption", "aria-label"]);
/** Post frontmatter fields that are never translated. */
const FIXED_FIELDS = ["date", "tags", "published", "audioUrl"] as const;

type Node = {
  type: string;
  value?: string;
  lang?: string | null;
  url?: string;
  name?: string | null;
  attributes?: { type: string; name?: string; value?: unknown }[];
  children?: Node[];
};

type Collected = Record<"code" | "inline code" | "URL" | "JSX" | "expression", string[]>;

function attributeValue(value: unknown): string {
  if (value === null || value === undefined) return "true";
  if (typeof value === "string") return JSON.stringify(value);
  return `{${(value as { value?: string }).value ?? ""}}`;
}

function collect(body: string): Collected {
  const tree = unified().use(remarkParse).use(remarkMdx).use(remarkGfm).parse(body) as Node;
  const out: Collected = { code: [], "inline code": [], URL: [], JSX: [], expression: [] };
  const walk = (node: Node) => {
    switch (node.type) {
      case "code":
        out.code.push(`${node.lang ?? ""}\n${node.value ?? ""}`);
        break;
      case "inlineCode":
        out["inline code"].push(node.value ?? "");
        break;
      case "link":
      case "image":
      case "definition":
        out.URL.push(node.url ?? "");
        break;
      case "mdxJsxFlowElement":
      case "mdxJsxTextElement": {
        const attrs = (node.attributes ?? [])
          .filter((a) => a.type !== "mdxJsxAttribute" || !TEXT_ATTRIBUTES.has(a.name ?? ""))
          .map((a) =>
            a.type === "mdxJsxAttribute"
              ? `${a.name}=${attributeValue(a.value)}`
              : `{${String((a as { value?: string }).value ?? "")}}`,
          );
        out.JSX.push(`<${node.name ?? ""}${attrs.length ? ` ${attrs.join(" ")}` : ""}>`);
        break;
      }
      case "mdxjsEsm":
      case "mdxFlowExpression":
      case "mdxTextExpression":
        out.expression.push(node.value ?? "");
        break;
    }
    for (const child of node.children ?? []) walk(child);
  };
  walk(tree);
  return out;
}

function compareLists(problems: string[], label: string, pt: string[], en: string[]) {
  const n = Math.max(pt.length, en.length);
  for (let i = 0; i < n; i++) {
    if (pt[i] !== en[i]) {
      problems.push(
        pt.length !== en.length
          ? `${label}: PT has ${pt.length}, EN has ${en.length}`
          : `${label} #${i + 1} differs: PT ${JSON.stringify(pt[i])} vs EN ${JSON.stringify(en[i])}`,
      );
      return;
    }
  }
}

function normalizeField(value: unknown): string {
  if (Array.isArray(value)) return JSON.stringify([...value].map(String).sort());
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return JSON.stringify(value ?? null);
}

/** Problems that block stamping a post; empty when everything that must be preserved is. */
export function checkPostPreservation(
  pt: { data: Record<string, unknown>; body: string },
  en: { data: Record<string, unknown>; body: string },
): string[] {
  const problems: string[] = [];
  for (const field of FIXED_FIELDS) {
    if (normalizeField(pt.data[field]) !== normalizeField(en.data[field])) {
      problems.push(`frontmatter "${field}" must be the same as in PT`);
    }
  }
  let a: Collected;
  let b: Collected;
  try {
    a = collect(pt.body);
    b = collect(en.body);
  } catch (err) {
    return [...problems, `MDX could not be parsed: ${(err as Error).message}`];
  }
  for (const key of Object.keys(a) as (keyof Collected)[])
    compareLists(problems, key, a[key], b[key]);
  return problems;
}

const FIXED_STRING_RE = [
  /^(https?:\/\/|mailto:|tel:)/i, // URLs
  /^\/\S*$/, // site paths
  /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/, // email addresses
  /^\d{4}(-\d{2}(-\d{2})?)?$/, // ISO dates, year-months, years
];

/** Problems that block stamping a JSON item: structure, key order and non-text values (FR-013). */
export function checkJsonPreservation(pt: unknown, en: unknown, path = ""): string[] {
  const at = path || "(root)";
  if (typeof pt === "string") {
    if (typeof en !== "string") return [`${at}: must be a string`];
    if (FIXED_STRING_RE.some((re) => re.test(pt)) && pt !== en) {
      return [`${at}: must stay ${JSON.stringify(pt)} (URL, email or date)`];
    }
    return [];
  }
  if (Array.isArray(pt)) {
    if (!Array.isArray(en)) return [`${at}: must be an array`];
    if (pt.length !== en.length) return [`${at}: PT has ${pt.length} items, EN has ${en.length}`];
    return pt.flatMap((v, i) => checkJsonPreservation(v, en[i], `${path}[${i}]`));
  }
  if (pt && typeof pt === "object") {
    if (!en || typeof en !== "object" || Array.isArray(en)) return [`${at}: must be an object`];
    const ptKeys = Object.keys(pt);
    const enKeys = Object.keys(en);
    if (ptKeys.join("\0") !== enKeys.join("\0")) {
      return [
        `${at}: keys must match PT in the same order (PT: ${ptKeys.join(", ")}; EN: ${enKeys.join(", ")})`,
      ];
    }
    return ptKeys.flatMap((k) =>
      checkJsonPreservation(
        (pt as Record<string, unknown>)[k],
        (en as Record<string, unknown>)[k],
        path ? `${path}.${k}` : k,
      ),
    );
  }
  return pt === en ? [] : [`${at}: must stay ${JSON.stringify(pt)}`];
}
