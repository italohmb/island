# Feature Specification: PT → EN Translation Workflow

**Feature Branch**: `003-translation-pt-en`

**Created**: 2026-12-19

**Status**: Draft

**Input**: User description: "Criar o fluxo automatizado de tradução do Português (fonte) para o Inglês (destino),
permitindo revisão humana sem perder edições manuais. Detecção de mudanças por hash (posts, currículo, textos de UI);
tradução com tom natural, técnico e profissional, preservando código, comandos, URLs, componentes MDX/JSX e estrutura
JSON; arquivos gerados como `auto`, revisados protegidos; tradução pelo Claude dentro do Claude Code com a assinatura
(`/translate-pt-en`, prompt versionado), sem API paga; detecção e `sourceHash` por scripts determinísticos
(`translate:status`, `translate:stamp`); sob demanda, na branch da mudança, nunca no CI nem no build; CI roda
`translate:status` (falha com `missing`, avisa `stale`); site builda e EN editável sem o Claude; PDF EN do CV
atualizado quando o CV EN mudar." (full text in `sdd-steps.md`, Passo 4)

## Clarifications

### Session 2026-12-19

- Q: When the PT source of a `reviewed` EN item changes, does the translator retranslate it (as requested) or only
  flag it (as Constitution v2.0.0 Principle II required)? → A: Middle ground. It shows what changed in the PT and asks
  the owner to confirm each reviewed file; only confirmed files are retranslated (marked `auto`), the rest stay
  untouched and `stale`. Constitution amended to v2.1.0 to allow this owner-confirmed exception.
- Q: For JSON items (UI texts, CV, profile, About), are staleness and `reviewed` status tracked per file or per entry?
  → A: Per file. One source hash and one status per JSON file; the translator changes only the entries whose PT text
  changed, but confirmation and status apply to the whole file.
- Q: In the one-time baseline, which status do the existing hand-written EN items (CV, profile, About, UI texts) get?
  → A: All `reviewed`; any later PT change to them requires the owner's confirmation before retranslation.
- Q: Should an EN page show an "automatic translation" notice when its JSON content (CV, profile, About, UI) is
  `auto`? → A: No. The notice stays on posts only (Spec 002); JSON items marked `auto` show nothing to visitors and do
  not block the build.

## User Scenarios & Testing *(mandatory)*

The only user of this feature is the site owner, who writes in Portuguese and wants the English side kept in sync
with as little manual work as possible, without ever losing English text they reviewed by hand. Visitors only see the
result: English pages that match the Portuguese ones, with the existing "automatic translation" notice on posts that
were not reviewed.

### User Story 1 - See what needs translation (Priority: P1)

After editing Portuguese content, the owner runs one status command and gets a list of every translatable item
(posts, CV, profile and About texts, UI texts) with its state: `missing` (no English version), `stale` (the
Portuguese changed since the English was made) or `ok`. The command needs no network and no AI.

**Why this priority**: Everything else depends on knowing, reliably and repeatably, what is out of date. On its own it
already lets the owner translate by hand with confidence that nothing was forgotten.

**Independent Test**: Change one sentence in a PT post, run the status command, and check that only that post is
listed as `stale`; delete an EN file and check it is listed as `missing`; revert both and check everything is `ok`.

**Acceptance Scenarios**:

1. **Given** all EN items match their PT sources, **When** the owner runs the status command, **Then** every item is
   `ok` and the command exits successfully.
2. **Given** the owner changed the body of a PT post, **When** the status command runs, **Then** that post is `stale`
   and all other items stay `ok`.
3. **Given** a new PT post without an EN file, **When** the status command runs, **Then** that post is `missing`.
4. **Given** the owner changed only a post's tags or publication flag, **When** the status command runs, **Then** the
   post stays `ok` (only translatable text counts).
5. **Given** a `reviewed` EN item whose PT source has not changed, **When** the status command runs, **Then** it is
   `ok` and never listed as pending.

---

### User Story 2 - Translate pending items with one command (Priority: P1)

In Claude Code, on the same feature branch as the PT change, the owner runs `/translate-pt-en`. It reads the pending
list, translates only the pending items following the versioned translation guide, writes the EN files marked `auto`,
records the source hash with the deterministic stamp command, and validates the content. The owner then reviews the
EN diff, marks it `reviewed` if happy, and opens the PR as usual.

**Why this priority**: This is the time saver the feature exists for. It is P1 together with Story 1 because a status
list without a translator still leaves all the writing to the owner.

**Independent Test**: Add a new PT post with a code block, a link and an MDX component; run `/translate-pt-en`; check
that an EN file appears marked `auto`, that code, link target and component are byte-identical to the PT, that the
status command then shows `ok`, and that the content check passes.

**Acceptance Scenarios**:

1. **Given** one `missing` post and one `stale` UI text, **When** the owner runs `/translate-pt-en`, **Then** only those
   two items are written, both marked `auto`, and no other EN file changes.
2. **Given** a PT post with fenced code, inline code, URLs, MDX/JSX components and frontmatter, **When** it is
   translated, **Then** title, summary and prose are in English, and code, commands, variable names, URLs, component
   tags and their attributes, and non-translatable metadata (date, tags, slug, publication flag) are unchanged.
3. **Given** a JSON source (UI texts, CV, profile, About), **When** it is translated, **Then** the EN file has exactly the
   same keys, nesting, ordering and non-text values as the PT; only text values change.
4. **Given** a translation was written, **When** the command finishes, **Then** the source hash was recorded by the
   deterministic stamp step (never typed by the AI), the status command shows the item as `ok`, and the content check
   passes.
5. **Given** nothing is pending, **When** the owner runs `/translate-pt-en`, **Then** it reports that and changes no file.

---

### User Story 3 - Human review is never lost (Priority: P1)

An EN item the owner marked `reviewed` is protected. The translator never rewrites it while its PT source is
unchanged. When its PT source changes, the item is reported as `stale`, and the translator retranslates it only if
the owner confirms that specific file after seeing what changed in the PT.

**Why this priority**: The constitution makes this non-negotiable (Principle II). Losing a hand-polished translation
would make the owner stop trusting the automation.

**Independent Test**: Mark an EN post `reviewed`, edit its text by hand, run `/translate-pt-en` with an unrelated
pending item, and check the reviewed file is untouched byte for byte.

**Acceptance Scenarios**:

1. **Given** a `reviewed` EN item with a matching source hash, **When** `/translate-pt-en` runs, **Then** that file is
   not modified.
2. **Given** a `reviewed` EN item whose PT source changed, **When** the status command runs, **Then** it is reported as
   `stale` and marked as previously reviewed, so the owner can tell it apart from `auto` items.
3. **Given** a `reviewed` EN item whose PT source changed, **When** `/translate-pt-en` runs, **Then** it shows what
   changed in the PT and asks the owner to confirm that file before retranslating it.
4. **Given** the owner confirms, **When** the retranslation is written, **Then** the item is marked `auto`, stamped, and
   the change is visible as a normal diff in the feature branch before the PR.
5. **Given** the owner declines (or does not answer), **When** the command finishes, **Then** the file is byte-for-byte
   unchanged and still reported as `stale`.

---

### User Story 4 - CI guards parity without AI (Priority: P2)

On every pull request, CI runs the status command in its CI mode: it fails if any item is `missing` and shows a
warning (without failing) if any item is `stale`. CI never calls an AI service and never translates.

**Why this priority**: The build already fails on a missing EN file (Specs 001/002); this adds the `stale` warning and a
clearer report. Useful, but the local flow works without it.

**Independent Test**: Open a PR with a stale EN post and check CI passes with a visible warning naming it; open a PR
with a missing EN file and check CI fails with a message naming it.

**Acceptance Scenarios**:

1. **Given** a PR where all items are `ok`, **When** CI runs, **Then** the status step passes with no warning.
2. **Given** a PR with a `stale` item, **When** CI runs, **Then** the status step passes and shows a warning that names
   the item.
3. **Given** a PR with a `missing` item, **When** CI runs, **Then** the status step fails and names the item.

---

### User Story 5 - English CV PDF stays in sync (Priority: P2)

When the English CV content changes, whether by translation or by hand, the English CV PDF is regenerated in the same
branch, so the downloadable PDF always matches the English CV page.

**Why this priority**: The existing CV PDF check (Spec 001) already fails CI when the PDF is out of date; this story
makes the translation flow regenerate it automatically instead of leaving the owner to discover the failure.

**Independent Test**: Translate a change in the PT CV with `/translate-pt-en` and check that the EN PDF and its
recorded hash were updated in the same run and the CV PDF check passes.

**Acceptance Scenarios**:

1. **Given** `/translate-pt-en` changed the EN CV, **When** it finishes, **Then** the EN CV PDF has been regenerated and
   the CV PDF check passes.
2. **Given** `/translate-pt-en` did not touch the EN CV, **When** it finishes, **Then** the CV PDFs are not changed.

---

### Edge Cases

- **EN file edited by hand while `auto`**: the owner may edit any EN file directly. Editing does not change the source
  hash, so the item stays `ok`; the owner may switch it to `reviewed`. The site builds without Claude.
- **PT file deleted**: an EN file whose PT source no longer exists is reported as an orphan; the build's parity check
  already fails on it.
- **Only formatting or whitespace changed in PT**: the hash uses the same normalization as Spec 002 (line endings
  normalized, trailing whitespace trimmed), so a trailing-newline change does not mark an item `stale`; any other text
  change does.
- **Invalid metadata in an EN file** (bad status value, malformed hash): the content check fails with the file and field
  named, as it does today for posts.
- **Translation output breaks the content** (invalid MDX/JSON, missing keys): the item is validated before its
  hash is stamped; on failure the command reports the error and does not stamp the hash, so the item stays pending.
- **Partial run** (the session stops halfway): items already written and stamped are `ok`; the rest stay pending; a
  second run continues from there.
- **New tag in a PT post**: tag labels live in the central tag list with both languages, written by the owner; they are
  outside translation and the existing check fails if a label is missing.
- **One or several JSON entries changed in one file**: the whole file is `stale` (status is per file); the translator
  MUST change only the entries whose PT text changed and keep the other EN entries byte-for-byte as they are. For a
  `reviewed` file, the owner's confirmation covers the whole file, and the file becomes `auto` after retranslation.

## Requirements *(mandatory)*

### Functional Requirements

**Detection (status)**

- **FR-001**: The project MUST provide a status command that lists every translatable PT item with its EN counterpart
  and a state of `missing`, `stale`, `ok` or `orphan` (an EN item whose PT source no longer exists). Translatable items are: each blog post, the CV, the profile texts, the
  About texts and the UI texts.
- **FR-002**: The state MUST come from comparing a hash of the current PT translatable content with the source hash
  stored with the EN item. For posts, the hash definition is the one already fixed in Spec 002 (title, summary and body
  of the PT version, normalized). For JSON items, the hash MUST cover only the content, independent of key-order or
  formatting differences that do not change meaning.
- **FR-003**: The status command MUST work offline, without AI, and give the same result for the same files every time.
- **FR-004**: The status output MUST show, for each pending item, its path, its state and whether the EN was `auto` or
  `reviewed`, and end with a count per state.
- **FR-005**: The status command MUST have a CI mode that exits with failure when any item is `missing` (or orphaned)
  and exits successfully, with a warning naming each item, when items are only `stale`.

**Translation metadata**

- **FR-006**: Every EN item MUST carry a translation status (`auto` or `reviewed`) and the source hash of the PT it
  was translated from (Constitution Principle II). Posts keep them in their EN frontmatter (Spec 002). JSON items MUST
  keep them without changing the shape of the content files the site reads, with one source hash and one status per
  JSON file (not per entry).
- **FR-007**: The source hash MUST be written only by a deterministic stamp command, never by the AI. The stamp command
  MUST be able to stamp a single item or all items it is given.
- **FR-008**: The existing EN items (written by hand before this feature) MUST receive metadata in a one-time baseline
  step, all marked `reviewed` with the current PT hash, so the status command starts with every item `ok`. Existing EN
  posts keep the metadata they already have (the first post is already `reviewed`). The owner can later switch any item
  to `auto` by hand.

**Translation (`/translate-pt-en`)**

- **FR-009**: The project MUST provide a `/translate-pt-en` command, run inside Claude Code with the owner's
  subscription, that: runs the status command; translates only pending items; writes each EN item marked `auto`; runs
  the stamp command for each written item; runs the content check; and reports what it changed.
- **FR-010**: The translation guide (tone, glossary of terms kept in English or Portuguese, preservation rules, steps)
  MUST be versioned in the repository and reviewable by PR.
- **FR-011**: A `reviewed` EN item whose PT source is unchanged MUST NEVER be rewritten. When the PT source of a
  `reviewed` item changes, `/translate-pt-en` MUST show the owner what changed in the PT source and ask for explicit
  confirmation for that file before retranslating it. If confirmed, the EN item is retranslated and marked `auto` again;
  if not confirmed (declined or no answer), the file stays byte-for-byte untouched and keeps being reported as `stale`.
  Each `reviewed` file is confirmed separately; confirming one never covers another (Constitution Principle II, v2.1.0).
- **FR-012**: Translations MUST read naturally in English with a technical and professional tone, and MUST translate
  title, summary, body and UI/CV/profile/About text values.
- **FR-013**: Translations MUST keep unchanged: fenced and inline code, commands, variable and file names, URLs and link
  targets, MDX/JSX component tags and their attributes, frontmatter fields that are not translatable (date, tags,
  publication flag), and the JSON structure (keys, nesting, order, non-text values).
- **FR-014**: If validating a translated item fails (schema, MDX, parity or preservation rules), the command MUST
  report the error and MUST NOT stamp that item, so it stays pending.
- **FR-015**: When an input of the EN CV PDF (EN CV or EN profile texts) changes in a run, the command MUST regenerate
  the EN CV PDF and its recorded hash in the same run; when none changes, the PDFs MUST stay untouched.

**Boundaries and cost**

- **FR-016**: Translation MUST run only on demand, started by the owner, on the feature branch of the PT change, before
  the PR. It MUST NEVER run on push, in CI or during the Vercel build.
- **FR-017**: No part of the site build, the CI or the deploy MAY call an AI service or need an AI credential. No paid
  API key is used anywhere (Constitution Principle I).
- **FR-018**: The site MUST keep building, and EN files MUST stay editable by hand, without Claude installed.
- **FR-019**: CI MUST run the status command in CI mode on every pull request.
- **FR-020**: The build's existing parity rule (every PT item needs an EN item, or the build fails) MUST keep working
  unchanged.
- **FR-021**: The automatic-translation notice MUST stay limited to EN posts marked `auto` (Spec 002). JSON items
  marked `auto` MUST NOT show any visitor-facing notice (pages, print or PDF) and MUST NOT fail the build or CI.

### Key Entities

- **Translatable item**: a PT source and its EN counterpart, identified by path. Kinds: post, CV, profile, About, UI
  texts. Has a state (`missing`, `stale`, `ok`, or orphan for an EN without PT).
- **Source hash**: a fingerprint of the PT translatable content at translation time, stored with the EN item. Defined
  per kind; for posts, as in Spec 002.
- **Translation status**: `auto` (written by automation, shows the automatic-translation notice on posts) or `reviewed`
  (approved by the owner, protected).
- **Translation guide**: the versioned instructions the translator follows (tone, glossary, preservation rules, steps).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: After any PT change, the owner gets the full list of affected items in under 5 seconds, with zero false
  `ok` and zero false `stale` results across the test cases.
- **SC-002**: From a finished PT post to a validated EN draft takes the owner a single command and no manual hash or
  metadata editing.
- **SC-003**: In 100% of test runs, `reviewed` items are left byte-for-byte identical unless their PT source changed and the owner confirmed that file.
- **SC-004**: In 100% of translated test fixtures, code blocks, URLs, component tags and JSON keys are identical to the
  PT source.
- **SC-005**: CI, build and deploy use zero AI calls and zero paid credentials; the site builds from a clean clone
  without Claude.
- **SC-006**: A PR with a missing translation never merges green; a PR with a stale translation always shows a warning
  that names the item.
- **SC-007**: The EN CV PDF never lags behind the EN CV content after a translation run (the CV PDF check passes).

## Assumptions

- The translator is Claude inside Claude Code, using the owner's existing Pro/Max subscription. The subscription does
  not cover API-key calls, so no script calls an AI API. An optional GitHub Action that runs the same command remotely
  is out of scope (tracked in issue #37).
- Translatable JSON items are all PT/EN pairs under the content folder (CV, profile, About) plus the UI texts. The
  central tag list already holds both languages and is written by hand; it is not part of translation.
- The post hash definition from Spec 002 does not change, so the published first post stays `ok` without restamping.
- Spec 002's content check already warns on stale EN posts; this feature extends the same idea to all item kinds and
  adds the CI report.
