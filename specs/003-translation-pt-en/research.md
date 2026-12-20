# Research: PT → EN Translation Workflow

All Technical Context unknowns are resolved below. The owner's plan input fixed the main shape of the design:

- the translator is a project skill run in Claude Code;
- detection and stamping are done by deterministic scripts;
- JSON metadata lives in sidecar files;
- CI runs the status command.

## R1. Translator runtime: Claude Code skill, not an API script

- **Decision**: `/translate-pt-en` is a project skill in `.agents/skills/translate-pt-en/SKILL.md`, exposed through the
  existing `.claude/skills` symlink. The skill holds the translation guide (tone, glossary, preservation rules) and the
  step-by-step procedure. Nothing in the repo calls an AI API.
- **Rationale**: The owner's Pro/Max subscription covers Claude Code but not API-key calls (Constitution Principle I,
  spec FR-017). A skill is versioned, reviewable by PR (FR-010) and runs locally, on the feature branch, on demand
  (FR-016).
- **Alternatives considered**:
  - A Node script calling the Anthropic API. Rejected: it needs a paid key.
  - A GitHub Action with `anthropics/claude-code-action` and `CLAUDE_CODE_OAUTH_TOKEN`. Deferred to issue #37
    (optional, after this spec). It reuses this skill unchanged.

## R2. Hash of JSON items

- **Decision**: `sha256(canonical(pt))`.
  - `canonical` is `JSON.stringify` of the parsed PT file with object keys sorted recursively, no whitespace, and
    every string LF-normalized.
  - The hash covers the whole file, text and non-text values alike.
  - The function lives in `src/lib/translation/hash.ts`, next to a re-export of the existing post hash
    (`src/lib/blog/source-hash.ts`, unchanged).
- **Rationale**:
  - Sorting the keys makes the hash ignore key order and formatting (spec FR-002).
  - Hashing non-text values too (URLs, dates, flags) means a PT change to them also marks the EN `stale`, so the
    translator copies the change. Parity checks would otherwise fail later.
  - It is simpler than picking out only the strings, and a non-text change is rare.
- **Alternatives considered**:
  - Hashing the raw file bytes. Rejected: reformatting the file would mark it `stale`.
  - Hashing only string values. Rejected: a changed link in the PT CV would go unnoticed.

## R3. Where JSON translation metadata lives

- **Decision**: one sidecar per EN JSON file, next to it, named `en.meta.json`:
  - `messages/en.meta.json`
  - `content/cv/en.meta.json`
  - `content/profile/en.meta.json`
  - `content/about/en.meta.json`

  Each holds `{ "sourceHash": "<64 hex>", "translationStatus": "auto" | "reviewed" }`. Posts keep both fields in their
  EN frontmatter (Spec 002).
- **Rationale**:
  - Content schemas are `strictObject`, and next-intl reads `messages/en.json` as-is, so adding fields inside the
    content files would break validation or leak into the UI (spec FR-006).
  - A sidecar next to its file makes the diff easy to read. It matches the owner's plan input.
  - The CV PDF inputs list files by explicit path (`content/cv/en.json`, `content/profile/en.json`), so the sidecars
    never change the PDF hash.
- **Alternatives considered**:
  - One manifest file (`content/translations.json`). Rejected: every translation would touch the same file, and the
    metadata would sit far from its content.
  - A `_meta` key inside each JSON file. Rejected: it needs schema exceptions and would ship in the messages bundle.

## R4. The list of translatable items

- **Decision**: one registry, `src/lib/translation/items.ts`, built from what already exists. `CONTENT_FILES` moves from
  `src/lib/content/check.ts` to `src/lib/content/files.ts`, so `check.ts` can use the registry without a circular
  import:
  - **posts**: every folder under the posts directory, using the Spec 002 loader and `ISLAND_POSTS_DIR`;
  - **JSON**: the `perLocale: true` entries of `CONTENT_FILES` in `src/lib/content/check.ts`, which are messages,
    profile, About and CV.

  `content/profile.json` (shared, not localized) and `content/tags.json` (both languages in one file) are not items.
- **Rationale**: there is one source of truth, so a new localized content file is picked up automatically by the
  content check, the status command and the stamp command.
- **Alternatives considered**: a hard-coded list in the scripts. Rejected: it would drift from `CONTENT_FILES`.

## R5. `translate:status` output and exit codes

- **Decision**: `node scripts/translate-status.ts [--ci] [--json]`.
  - Default output is a table with one line per item: path, kind, state, previous status. It ends with counts per
    state.
  - `--json` prints the same data as JSON, for the skill to read.
  - `--ci`:
    - exits 1 if any item is `missing` or `orphan`;
    - prints a GitHub `::warning file=…::` annotation for each `stale` item and exits 0.
  - The metadata of an item counts as *invalid* when it is absent or malformed (for example, a JSON sidecar is
    missing). Invalid metadata is reported as `stale` with the reason "no metadata", and `content:check` treats it as
    an error.
- **Rationale**: one script serves the owner, the skill and CI (FR-001–FR-005, FR-019). The annotations make stale
  items visible on the PR without failing it.
- **Alternatives considered**: a separate CI script. Rejected: it would duplicate the classification logic.

## R6. `translate:stamp`: validate first, then stamp; mark as reviewed

- **Decision**: `node scripts/translate-stamp.ts <path...> [--reviewed] [--baseline]`. Each path is a PT or EN item
  file.
  - **Default mode** validates each given EN item, with the computed PT hash already inserted (so a new EN post
    without `sourceHash` can pass the schema), and only then writes `sourceHash` = current PT hash. It also sets
    `translationStatus: auto`: in the frontmatter for posts, in the sidecar for JSON. Validation covers:
    - the schema (Spec 001/002);
    - for posts, that the MDX compiles;
    - the parity checks that already exist (message keys and placeholders, CV parity);
    - the preservation check (R7).

    If validation fails, the script prints the errors, writes nothing for that item and exits 1 (FR-014).
  - **`--reviewed`** sets `translationStatus: reviewed` without changing the hash. It refuses an item that is not
    `ok`, so a `stale` file cannot be "reviewed" into `ok`.
  - **`--baseline`** writes the metadata of every JSON item that has none, marked `reviewed`, with the current PT hash
    (FR-008, clarification Q3). It refuses items whose metadata already exists. It is used once, in this feature.
  - Frontmatter is edited line by line: only the `sourceHash:` and `translationStatus:` lines are replaced or added.
    The rest of the file is kept byte for byte. Sidecars are written as 2-space JSON with a final newline, which is
    the Prettier format.
- **Rationale**: the hash is never typed by the AI (FR-007). Validating before stamping means a broken translation
  stays pending. A separate mode for marking files as reviewed protects the meaning of `reviewed`.
- **Alternatives considered**:
  - The skill runs `content:check` and stamps only if it passes. Rejected: `content:check` validates the whole repo,
    so unrelated errors would block the stamp, and a new EN post needs a hash before its schema passes.
  - Letting the owner edit `translationStatus` by hand. This remains possible (FR-018). `--reviewed` is the safe
    shortcut.

## R7. Deterministic preservation check (SC-004)

- **Decision**: `src/lib/translation/preserve.ts` compares PT and EN and reports any difference in content that must
  not be translated (FR-013).
  - **Posts**: the MDX is parsed with the existing `remark-parse` + `remark-mdx` + `remark-gfm`. The check compares:
    - fenced code blocks (language and content) and inline code, in order;
    - link and image URLs;
    - MDX/JSX element names and attribute values, except attributes known to carry text (`alt`, `title`, `label`,
      `caption`);
    - frontmatter fields that are not translated (`date`, `tags`, `published`, `audioUrl`).
  - **JSON**: the check compares:
    - the key structure (same keys, same nesting, same array lengths, same key order);
    - all non-string values;
    - strings that are URLs, email addresses or ISO dates.
- **Rationale**: preservation becomes testable without an AI and is enforced at stamp time. A translation that breaks
  a code block or a link is never stamped. The existing parsers are reused, so no dependency is added.
- **Alternatives considered**:
  - Trusting the skill's instructions alone. Rejected: SC-004 needs to be verified.
  - Comparing raw code-fence text with a regex. Rejected: it is fragile with nested fences and JSX.

## R8. The `/translate-pt-en` procedure and the confirmation for reviewed files

- **Decision**: the skill's steps are:
  1. Check that the current branch is not `main`. Run `npm run translate:status -- --json`. Stop if nothing is
     pending.
  2. Split the pending items into `missing`, `stale` + `auto` and `stale` + `reviewed`.
  3. For each `stale` + `reviewed` item, show the PT change since the last stamp: `git diff` of the PT file from the
     commit where the EN metadata was last written. If that commit cannot be found, show the full PT. Then ask the
     owner, with one question per file, whether to retranslate. If the owner declines or does not answer, the file is
     skipped (FR-011).
  4. Translate:
     - a post: the whole EN file, from the PT;
     - a `stale` JSON file: only the entries whose PT value changed, comparing the PT at the last stamp with the
       current PT, plus new keys; removed keys are deleted.

     Write the files with `translationStatus: auto`. For new posts, leave out `sourceHash`.
  5. Run `npm run translate:stamp -- <paths>`. If an item fails validation, fix it and run the stamp again, at most
     2 times. After that, leave the item unstamped and report it.
  6. If `npm run cv:check` fails, run `npm run cv:pdf -- --stale` (R9).
  7. Run `npm run content:check` and `npm run translate:status`. Report what changed and what is still pending.
- **Rationale**:
  - Step 3 implements clarification Q1 (option C) and Constitution v2.1.0.
  - Step 4 implements the rule that only changed JSON entries are edited (clarification Q2).
  - Deterministic scripts frame every AI step.
- **Alternatives considered**:
  - Retranslating whole JSON files. Rejected: it would rewrite reviewed wording that did not change.
  - One confirmation for all reviewed files. Rejected by clarification Q1: each file needs its own confirmation.

## R9. Regenerating only the out-of-date CV PDF

- **Decision**: add a `--stale` flag to `scripts/generate-cv-pdf.ts`. It prints only the locales whose input hash
  differs from `public/cv-pdf.hash.json`, then rewrites the hash file. Without the flag, the script works as today.
- **Rationale**:
  - FR-015 says the PDFs must stay untouched when the EN CV does not change.
  - Printing a PDF embeds a creation date, so regenerating both locales would add a spurious diff to the PT PDF.
  - The EN PDF depends on `content/cv/en.json` and `content/profile/en.json`, so a profile translation can make it
    out of date too. The skill therefore asks `cv:check` instead of testing paths.
- **Alternatives considered**: always running the plain `cv:pdf`. Rejected: noisy diffs to the PT PDF.

## R10. Relationship with `content:check`

- **Decision**: `content:check` uses the same registry and classification:
  - **errors**: invalid or absent EN metadata (posts and sidecars), malformed hash, unknown status, and a sidecar
    without its EN file;
  - **warnings**: `stale` items of every kind. Until now, only posts were warned about.

  The post-specific hash code in `check.ts` moves to `src/lib/translation/`.
- **Rationale**:
  - The build (`prebuild`) keeps failing on structural problems (FR-020).
  - `stale` stays a warning everywhere, never a build failure, which matches the clarified CI behavior.
- **Alternatives considered**: keeping the two checks separate. Rejected: two definitions of `stale` would drift.

## R11. Glossary and tone

- **Decision**: the skill's glossary starts small and lives in `SKILL.md`:
  - **site and section names**: "Ilha" → "Island", "Sobre" → "About", "Projetos" → "Projects";
  - **professional titles**: kept in their usual English form (for example, "Engenheiro de Dados Sênior" → "Senior
    Data Engineer");
  - **product, library and service names**: never translated (Vercel, Next.js, Airflow, Redshift, Claude Code);
  - **Portuguese terms the owner uses on purpose**: kept, in italics, and not glossed unless the PT glosses them.

  Tone: natural, technical and professional, first person when the PT is in first person. Keep the owner's sentence
  rhythm; no added content.
- **Rationale**: FR-010 and FR-012. The glossary grows by PR.
- **Alternatives considered**: a separate glossary file. Rejected: one file is easier to review for now.
