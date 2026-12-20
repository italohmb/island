// Temporary repository with valid PT/EN content, for translation tests (tasks.md T002).
// Translation tests use it so they never touch the real content.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { sourceHash } from "../../../src/lib/blog/source-hash.ts";
import { readPostSource } from "../../../src/lib/blog/source.ts";
import { jsonSourceHash } from "../../../src/lib/translation/hash.ts";

export const cv = (lang: "pt" | "en") => ({
  summary: lang === "pt" ? "Resumo" : "Summary",
  experience: [
    {
      organization: "Org",
      role: lang === "pt" ? "Engenheiro" : "Engineer",
      start: "2020-02",
      end: "2026-02",
      highlights: [{ title: "A", period: "2025", text: lang === "pt" ? "Texto" : "Text" }],
    },
  ],
  education: [{ institution: "UFCG", degree: "BSc", kind: "degree", year: "2019" }],
  skills: [{ group: "Langs", items: ["Python"] }],
  languages: [{ language: "Português", proficiency: lang === "pt" ? "Nativo" : "Native" }],
});

export const JSON_PAIRS: Record<string, { pt: unknown; en: unknown }> = {
  messages: {
    pt: { nav: { home: "Início", hello: "Olá {name}" } },
    en: { nav: { home: "Home", hello: "Hi {name}" } },
  },
  "content/profile": {
    pt: { role: "Engenheiro", location: "Brasil", intro: "Oi", placeholder: false },
    en: { role: "Engineer", location: "Brazil", intro: "Hi", placeholder: false },
  },
  "content/about": {
    pt: { paragraphs: ["Parágrafo"], placeholder: false },
    en: { paragraphs: ["Paragraph"], placeholder: false },
  },
  "content/cv": { pt: cv("pt"), en: cv("en") },
};

export const PT_POST = `---
title: "Olá mundo"
date: 2026-12-01
summary: "Um resumo curto."
tags: [teste]
published: true
translationStatus: source
---

Texto com \`npm run dev\` e um [link](https://example.com/a).

\`\`\`ts
const answer = 42;
\`\`\`

<Callout type="info" title="Atenção">Cuidado</Callout>
`;

export const EN_POST_BODY = `
Text with \`npm run dev\` and a [link](https://example.com/a).

\`\`\`ts
const answer = 42;
\`\`\`

<Callout type="info" title="Heads up">Careful</Callout>
`;

export function enPost(hash: string | null, status = "reviewed", body = EN_POST_BODY): string {
  return [
    "---",
    'title: "Hello world"',
    "date: 2026-12-01",
    'summary: "A short summary."',
    "tags: [teste]",
    "published: true",
    `translationStatus: ${status}`,
    ...(hash ? [`sourceHash: "${hash}"`] : []),
    "---",
    body,
  ].join("\n");
}

const roots: string[] = [];

export function write(root: string, rel: string, content: string | object): void {
  const abs = join(root, rel);
  mkdirSync(dirname(abs), { recursive: true });
  writeFileSync(
    abs,
    typeof content === "string" ? content : `${JSON.stringify(content, null, 2)}\n`,
  );
}

export function read(root: string, rel: string): string {
  return readFileSync(join(root, rel), "utf8");
}

export function postHash(root: string, slug: string, dir = "content/posts"): string {
  const pt = readPostSource(root, dir, slug, "pt");
  if (!pt) throw new Error(`no PT post ${slug}`);
  return sourceHash({
    title: String(pt.data.title),
    summary: String(pt.data.summary),
    body: pt.body,
  });
}

/**
 * A repo where every item is `ok`: JSON pairs with `reviewed` sidecars (unless `sidecars: false`)
 * and one post (`ola-mundo`) whose EN is `reviewed` and stamped.
 */
export function makeRepo(options: { sidecars?: boolean; posts?: boolean } = {}): string {
  const root = mkdtempSync(join(tmpdir(), "island-translation-"));
  roots.push(root);
  write(root, "content/profile.json", {
    name: "Nome",
    links: [{ kind: "email", url: "mailto:contato@italohmb.dev", label: "contato@italohmb.dev" }],
  });
  for (const [dir, pair] of Object.entries(JSON_PAIRS)) {
    write(root, `${dir}/pt.json`, pair.pt as object);
    write(root, `${dir}/en.json`, pair.en as object);
    if (options.sidecars !== false) {
      write(root, `${dir}/en.meta.json`, {
        sourceHash: jsonSourceHash(pair.pt),
        translationStatus: "reviewed",
      });
    }
  }
  if (options.posts !== false) {
    write(root, "content/tags.json", { teste: { pt: "Teste", en: "Test" } });
    write(root, "content/posts/ola-mundo/pt.mdx", PT_POST);
    write(root, "content/posts/ola-mundo/en.mdx", enPost(postHash(root, "ola-mundo")));
  }
  return root;
}

export function cleanupRepos(): void {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
}
