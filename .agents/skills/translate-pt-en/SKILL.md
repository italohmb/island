---
name: translate-pt-en
description: Translate pending Portuguese (PT) site content to English (EN) — blog posts, CV, profile, About and UI texts — after the owner edits PT, on a feature branch. Use when the owner runs /translate-pt-en or asks to translate, update or sync the English version. Deterministic scripts decide what is pending and write the hashes; you only write the English text.
---

# /translate-pt-en

Portuguese is the only source. You translate it into English. Two scripts do the rest:

- `translate:status` decides what is pending;
- `translate:stamp` validates each translation and records its `sourceHash`.

You never decide what is pending and you never write a hash. Spec: `specs/003-translation-pt-en/`.
Constitution: Principle II (v2.1.0).

## 1. Guardrails (never break these)

- **Never run on `main`.** If `git branch --show-current` prints `main`, stop and ask the owner to create a feature
  branch.
- **Never change a PT file** (`pt.mdx`, `pt.json`).
- **Never type, compute or edit `sourceHash`**, in frontmatter or in `en.meta.json`. Only `npm run translate:stamp`
  writes it.
- **Never rewrite an EN item whose status is `reviewed`** without the owner's explicit "yes" for that specific file
  (step 3).
- **Never touch** `content/tags.json` or `content/profile.json`. The owner writes both languages there.
- **Never translate items that are `ok`.** Only work on what `translate:status` reports.
- **Never call an API or use a paid key.** This runs in Claude Code with the owner's subscription.

## 2. Find what is pending

```bash
npm run translate:status -- --json
```

- If `errors` is not empty, report the errors and stop.
- If every item is `ok`, say "Nothing to translate" and stop, without changing any file.

Otherwise, split the pending items into:

- **missing**: there is no EN file yet;
- **stale + auto** (or no metadata): the PT changed and the EN was never approved. Translate it;
- **stale + reviewed**: the PT changed and the EN was approved by the owner. Ask first (step 3);
- **orphan**: the EN exists but the PT is gone. Do not translate; report it so the owner can delete the EN or restore
  the PT.

## 3. Ask before touching a reviewed file

For **each** `stale` + `reviewed` item, one at a time:

1. Find the commit where its hash was last stamped. Use `storedHash` from the status JSON, and the EN path for posts
   or `metaPath` for JSON:

   ```bash
   git log -1 --format=%H -S"<storedHash>" -- <enPath or metaPath>
   ```

2. Show the owner what changed in the PT since then: `git diff <commit> -- <ptPath>`. Also check
   `git diff -- <ptPath>` for changes that are not committed yet. If no commit is found, show the whole PT file and
   say so.
3. Ask exactly one yes/no question about **this file only**, with the AskUserQuestion tool when it is available:
   "Retranslate `<enPath>` (currently reviewed)? It will become `auto`."
4. Only a clear "yes" allows step 4 for that file. If the answer is no, unclear or missing, leave the file untouched
   byte for byte and list it as "kept (still stale)" in the report. One "yes" never covers another file.

## 4. Translate

Write the English directly into the EN file.

### Posts (`content/posts/<slug>/en.mdx`)

- Translate `title`, `summary` and the body from the PT file.
- Copy `date`, `tags`, `published` and `audioUrl` exactly from the PT.
- Set `translationStatus: auto`.
- For a new post, leave out `sourceHash`; the stamp adds it. For an existing post, leave the current `sourceHash` line
  as it is; the stamp replaces it.
- Keep the frontmatter field order of the existing EN file, or of the PT file for a new post, with `sourceHash` after
  `translationStatus`.
- `summary` stays one line, at most 200 characters.

### JSON (`messages/en.json`, `content/{cv,profile,about}/en.json`)

- **Missing file**: translate every text value of the PT file.
- **Stale file**: translate **only the entries whose PT value changed**. Compare the PT at the last stamp
  (`git show <commit>:<ptPath>`, commit from step 3) with the current PT:
  - add the keys that are new in the PT;
  - delete the keys that were removed from the PT;
  - keep every other EN value byte for byte, even if you would word it differently.

  If no commit is found, compare the PT with the EN and change only the entries that clearly no longer match.
- Keep the same keys, in the same order, with the same nesting and array lengths.
- Translate only string values that are human text. Copy numbers, booleans, URLs, email addresses, dates (`2020-02`),
  enum-like values (`"degree"`, `"email"`) and `placeholder` flags exactly.
- Keep ICU placeholders exactly as they are: `{name}`, `{count, plural, …}`. Translate only the text around them.
- Then set the sidecar status: the stamp writes `en.meta.json` for you. Do not edit it.

### Translation rules (FR-012)

- Tone: natural, technical and professional English that reads as if written in English. Stay faithful to the PT: do
  not add, drop or soften ideas, and do not add explanations.
- Keep the owner's voice: first person when the PT is in first person, and the same sentence rhythm and paragraph
  breaks. Write in American English.
- Translate headings, alt text, link text and the text attributes of components (`title`, `label`, `caption`, `alt`).

### Preserve exactly (FR-013; the stamp rejects any difference)

- Fenced code blocks (language and content) and `inline code`.
- Commands, variable, function and file names, and paths.
- URLs and link targets, including image paths.
- MDX/JSX component names, imports, expressions `{…}` and non-text attributes (`type="info"`, `level={2}`).
- Markdown structure: the same headings, lists, tables and number of paragraphs where possible.

### Glossary

| PT | EN |
|---|---|
| Ilha (the site) | Island |
| Início | Home |
| Sobre | About |
| Currículo | CV |
| Projetos | Projects |
| Engenheiro(a) de Dados Sênior | Senior Data Engineer |
| pipeline, deploy, commit, pull request, branch | keep as is |

- Product, library and service names are never translated: Vercel, Next.js, Airflow, Redshift, Claude Code, GitHub.
- A Portuguese word the owner uses on purpose (a name, an expression with no real equivalent) stays in Portuguese, in
  italics, and is not explained unless the PT explains it.
- Add new terms here by PR when a translation choice should stay consistent.

## 5. Stamp (validate, then record the hash)

```bash
npm run translate:stamp -- <enPath> [<enPath> ...]
```

For a `stale` + `reviewed` file the owner confirmed in step 3, stamp it on its own with the confirmation flag. Never
pass this flag for a file without a clear "yes" for that file:

```bash
npm run translate:stamp -- --confirm-reviewed <enPath>
```

- `stamped`: the item is validated and recorded as `auto`.
- `refused: validation failed`: fix the EN so that it passes (schema, MDX, message keys and placeholders, CV
  structure, preservation) and run the stamp again for that item. Do this at most 2 times. After that, leave the item
  unstamped and report the errors: it stays pending (FR-014).
- `refused: reviewed and stale`: the file is `reviewed`. Stamp it with `--confirm-reviewed` only if the owner said
  yes for it in step 3; otherwise revert it with `git checkout -- <enPath>` and list it as kept.
- `refused: already reviewed and up to date`: you translated something that was not pending. Revert it with
  `git checkout -- <enPath>`.

## 6. CV PDF

```bash
npm run cv:check || npm run cv:pdf -- --stale
```

- If the EN CV or the EN profile changed, the EN PDF is out of date. `--stale` rebuilds the site and prints only the
  out-of-date locale (FR-015).
- When `cv:check` passes, the PDFs stay untouched.

## 7. Final checks and report

```bash
npm run content:check
npm run translate:status
```

Report to the owner, in their language:

- **Translated and stamped**: the paths, each as `auto`.
- **Kept**: reviewed files the owner declined, still stale.
- **Refused**: items that failed validation twice, with the errors.
- **Orphans**: if any.
- **CV PDF**: regenerated (which locale) or unchanged.
- **Next step**: review the EN diff (`git diff -- '*en.*'`). Mark each approved file as reviewed with
  `npm run translate:stamp -- --reviewed <enPath>`, or leave it as `auto` (posts then show the automatic-translation
  notice). Then commit, open the PR and let CI run.

Do not commit or push unless the owner asks.
