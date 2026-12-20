---
description: "Task list for 003-translation-pt-en"
---

# Tasks: PT → EN Translation Workflow

**Input**: Design documents from `/specs/003-translation-pt-en/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md),
[data-model.md](data-model.md), [contracts/](contracts/), [quickstart.md](quickstart.md)

**Tests**: Included. Constitution Principle VII requires tests for every behavior change, and SC-001, SC-003 and
SC-004 need deterministic checks. Within each story, write the tests first and confirm they fail before
implementing. The AI steps of `/translate-pt-en` are validated manually with [quickstart.md](quickstart.md).

**Organization**: Tasks are grouped by user story so each story can be implemented and tested on its own.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: US1–US5 from spec.md
- Paths are relative to the repository root (single Next.js project, see plan.md)

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: npm script entries and test plumbing

- [X] T001 Add the npm scripts to `package.json`:
  - `translate:status`: `node scripts/translate-status.ts`
  - `translate:stamp`: `node scripts/translate-stamp.ts`

  Contract: [contracts/scripts.md](contracts/scripts.md). Do not add any dependency (plan: no new dependency).
- [X] T002 [P] Add a temp-repo test helper in `tests/unit/helpers/temp-repo.ts`. It creates a temporary root with
  `messages/`, `content/{cv,profile,about}/` and `content/posts/` pairs copied from `tests/fixtures` or written
  inline. Translation tests use it so they never touch real content.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: The hash, the metadata schema and the item registry that every story uses

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

- [X] T003 [P] Write `tests/unit/translation-hash.test.ts`. It covers:
  - the JSON canonical hash ignores key order and whitespace and normalizes CRLF inside strings;
  - a change to a non-string value changes the hash;
  - the post hash re-export returns `e41d7a00…6622` for `content/posts/hello-world/pt.mdx`, so the Spec 002
    definition is unchanged (data-model.md "Source hash").
- [X] T004 Implement `src/lib/translation/hash.ts`: `jsonSourceHash(value)` and a re-export of `sourceHash` from
  `src/lib/blog/source-hash.ts` (research R2). Make T003 pass.
- [X] T005 [P] Add `TranslationMetaSchema` to `src/lib/content/schemas.ts`. It is a strict object with
  `TranslationMeta.sourceHash` and `TranslationMeta.translationStatus` as defined in data-model.md. Reuse the hash
  regex and the status enum of `PostFrontmatterEnSchema`, so `PostTranslationFields.sourceHash` and
  `PostTranslationFields.translationStatus` keep a single definition. Add schema cases (valid, extra key, bad hash,
  bad status) to `tests/unit/blog-schemas.test.ts`.
- [X] T006 [P] Write `tests/unit/translation-items.test.ts`. On a temp repo, the registry returns:
  - one post item per folder, honoring `ISLAND_POSTS_DIR`;
  - one JSON item per `perLocale` entry of `CONTENT_FILES`;
  - no items for `content/profile.json` or `content/tags.json`.
- [X] T007 Implement `src/lib/translation/items.ts`. It builds `TranslatableItem.id`, `TranslatableItem.kind`,
  `TranslatableItem.ptPath`, `TranslatableItem.enPath` and `TranslatableItem.metaPath` as defined in data-model.md
  (research R4). It derives the JSON items from `CONTENT_FILES`, moved from `src/lib/content/check.ts` to the new
  `src/lib/content/files.ts` (so `check.ts` can import the registry without a cycle), and
  the posts from `listPostFolders`/`postsDir()`. Make T006 pass.

**Checkpoint**: Hash, schema and registry are ready. Story work can start.

---

## Phase 3: User Story 1 - See what needs translation (Priority: P1) 🎯 MVP

**Goal**: One offline command lists every item as `missing`, `stale`, `ok` or `orphan`. The real repo starts with
every item `ok`.

**Independent Test**: Quickstart scenarios 1 and 2. Edit a PT post and only that post is `stale`; delete an EN file
and it is `missing`; change only tags and it stays `ok`.

### Tests for User Story 1

- [X] T008 [P] [US1] Write `tests/unit/translation-status.test.ts`. It covers every row of the state rules table in
  data-model.md:
  - `missing`, `orphan`;
  - `stale` with reason `PT changed` and with reason `no metadata`;
  - `ok`;
  - a `reviewed` + `ok` item is not pending (US1 scenario 5);
  - changing only `tags`/`published` keeps a post `ok` (US1 scenario 4);
  - the table and JSON formatters match [contracts/scripts.md](contracts/scripts.md).
- [X] T009 [P] [US1] Extend `tests/unit/content-check.test.ts`. Each of these is an error:
  - a JSON EN item without a sidecar;
  - an invalid sidecar;
  - a sidecar without its EN file.

  A stale JSON item is a warning, not an error. A valid `auto` sidecar produces no error and no warning (FR-021). The existing stale-post warning still works (research R10).
- [X] T010 [P] [US1] Write the `--baseline` cases in `tests/unit/translation-stamp.test.ts`:
  - it creates a sidecar for each JSON item without one, marked `reviewed`, with the current PT hash;
  - it skips and reports items that already have a sidecar;
  - it never touches posts;
  - the file format is 2-space JSON with a final newline.

### Implementation for User Story 1

- [X] T011 [US1] Implement `src/lib/translation/status.ts`:
  - read the metadata (post frontmatter or `TranslationMeta` sidecar);
  - classify each item, setting `TranslatableItem.state`, `TranslatableItem.status` and `TranslatableItem.reason` as
    defined in data-model.md;
  - expose `formatStatusTable` and `statusToJson`.

  Make T008 pass.
- [X] T012 [US1] Create `scripts/translate-status.ts`, a thin CLI over `status.ts` with `--json`. The default exit
  code follows [contracts/scripts.md](contracts/scripts.md). It must run in under 5 s on the fixtures (SC-001).
- [X] T013 [US1] Refactor `src/lib/content/check.ts` to use `src/lib/translation/status.ts`:
  - errors: absent or invalid metadata on any EN item, and a sidecar without its EN file;
  - warnings: `stale` items of every kind;
  - keep the existing post messages and the `--release` behavior.

  Make T009 pass.
- [X] T014 [US1] Implement `src/lib/translation/stamp.ts` (`baseline()`) and `scripts/translate-stamp.ts` with
  `--baseline` only, writing `TranslationMeta.sourceHash` and `TranslationMeta.translationStatus` (data-model.md,
  research R6). Make T010 pass.
- [X] T015 [US1] Run `npm run translate:stamp -- --baseline` on the real repo. Commit the four sidecars:
  - `messages/en.meta.json`
  - `content/cv/en.meta.json`
  - `content/profile/en.meta.json`
  - `content/about/en.meta.json`

  Then check that `npm run translate:status` shows every item `ok` and `npm run content:check` passes (FR-008,
  clarification Q3).

**Checkpoint**: US1 works on its own. The owner can see what is pending and translate by hand.

---

## Phase 4: User Story 2 - Translate pending items with one command (Priority: P1)

**Goal**: `/translate-pt-en` translates only the pending items, and `translate:stamp` validates each one and records
its hash.

**Independent Test**: Quickstart scenarios 3, 4 and 7.

### Tests for User Story 2

- [X] T016 [P] [US2] Write `tests/unit/translation-preserve.test.ts`. It covers every row of the preservation profile
  in data-model.md:
  - **posts**: fenced code (language + content), inline code, link and image URLs, JSX element names and
    non-text attributes; the text attributes `alt`/`title`/`label`/`caption` may differ; the frontmatter fields
    `date`/`tags`/`published`/`audioUrl`;
  - **JSON**: key paths, key order, array lengths, non-string values, and URL, email and ISO-date strings;
  - translated prose passes.
- [X] T017 [P] [US2] Add the default-mode cases to `tests/unit/translation-stamp.test.ts`:
  - it stamps a valid post, replacing only the `sourceHash:`/`translationStatus:` lines and keeping every other byte;
  - it adds `sourceHash` when it is absent (new EN post): validation runs with the computed hash inserted;
  - it writes the sidecar `auto` for JSON;
  - it refuses, writing nothing, on: schema error, MDX compile error, a message key or placeholder mismatch, a CV
    parity error, a preservation error, or a missing EN file;
  - the exit code is 1 when any item is refused.

### Implementation for User Story 2

- [X] T018 [US2] Implement `src/lib/translation/preserve.ts` (research R7) with the existing `unified` +
  `remark-parse` + `remark-mdx` + `remark-gfm`, and no new dependency. Make T016 pass.
- [X] T019 [US2] Export per-item validators from `src/lib/content/check.ts` so `stamp.ts` can validate one item
  without the whole repo:
  - post schema + MDX compile;
  - messages keys and placeholders;
  - CV parity;
  - schema per JSON file.
- [X] T020 [US2] Add the default mode to `src/lib/translation/stamp.ts` and `scripts/translate-stamp.ts`:
  - validate (T019 + `preserve.ts`) with the computed PT hash inserted into the EN data, then write `PostTranslationFields.sourceHash` and
    `PostTranslationFields.translationStatus` with a frontmatter line edit, or the `TranslationMeta` sidecar, as
    defined in data-model.md;
  - print the per-item output from [contracts/scripts.md](contracts/scripts.md).

  Make T017 pass.
- [X] T021 [US2] Write `.agents/skills/translate-pt-en/SKILL.md` with every section listed in
  [contracts/translate-skill.md](contracts/translate-skill.md):
  - guardrails;
  - the procedure from research R8, with exact commands;
  - the confirmation step for reviewed files;
  - translation, preservation and JSON rules (only changed entries, ICU placeholders);
  - the glossary from research R11;
  - the final report.

  Check that `.claude/skills/translate-pt-en` resolves through the symlink.

**Checkpoint**: US1 + US2 cover the full translate flow for `missing` and `auto` items.

---

## Phase 5: User Story 3 - Human review is never lost (Priority: P1)

**Goal**: `reviewed` items are protected deterministically. Retranslation happens only after the owner confirms that
file.

**Independent Test**: Quickstart scenario 5, plus the unit tests below.

### Tests for User Story 3

- [X] T022 [P] [US3] Add the protection cases to `tests/unit/translation-stamp.test.ts`:
  - `--reviewed` sets `reviewed` without changing the hash;
  - `--reviewed` refuses a `stale` item;
  - the default mode refuses an item that is `reviewed` + `ok`, so it cannot downgrade an approved translation without
    a PT change;
  - the default mode on a `reviewed` + `stale` item (after confirmation) writes `auto`.

### Implementation for User Story 3

- [X] T023 [US3] Add `--reviewed` and the `reviewed` + `ok` guard to `src/lib/translation/stamp.ts` and
  `scripts/translate-stamp.ts`, following the status lifecycle in data-model.md. Make T022 pass.
- [X] T024 [US3] Check that `SKILL.md` covers the protection flow (FR-011):
  - it finds the commit of the last stamp (`git log -S<sourceHash>` on the EN file or sidecar);
  - it shows the PT diff since then, or the full PT if that commit cannot be found;
  - it asks one question per reviewed file;
  - it skips the file when the answer is no or there is no answer;
  - for a JSON file, it changes only the entries whose PT changed between that commit and now.

**Checkpoint**: P1 scope complete (US1–US3).

---

## Phase 6: User Story 4 - CI guards parity without AI (Priority: P2)

**Goal**: CI fails on `missing`/`orphan` items and warns on `stale` items.

**Independent Test**: Quickstart scenario 8.

- [X] T025 [P] [US4] Add the `--ci` cases to `tests/unit/translation-status.test.ts`:
  - exit 0 with a `::warning file=…::` line per `stale` item;
  - exit 1 with a `::error file=…::` line per `missing`/`orphan` item;
  - exit 0 and no annotations when everything is `ok`.
- [X] T026 [US4] Add `--ci` to `scripts/translate-status.ts`, following [contracts/scripts.md](contracts/scripts.md).
  Make T025 pass.
- [X] T027 [US4] Add `npm run translate:status -- --ci` after `content:check` in the `quality` job of
  `.github/workflows/ci.yml`. Confirm no workflow references an AI credential (FR-017).

---

## Phase 7: User Story 5 - English CV PDF stays in sync (Priority: P2)

**Goal**: Only the out-of-date CV PDF is regenerated.

**Independent Test**: Quickstart scenario 6.

- [X] T028 [P] [US5] Add a `staleLocales(root)` case to `tests/unit/cv-hash.test.ts`. It returns only the locales
  whose input hash differs from `public/cv-pdf.hash.json`; a change to a sidecar returns none (research R3, R9).
- [X] T029 [US5] Implement `staleLocales` in `scripts/lib/cv-hash.ts`, and `--stale` in
  `scripts/generate-cv-pdf.ts`:
  - print only the stale locales;
  - skip the build and server when none is stale;
  - always rewrite `public/cv-pdf.hash.json` with both hashes.

  Make T028 pass.
- [X] T030 [US5] Confirm that `SKILL.md` step 6 runs `npm run cv:check` and, if it fails,
  `npm run cv:pdf -- --stale` (FR-015).

---

## Phase 8: Polish & Cross-Cutting Concerns

- [X] T031 [P] Add a "Translating to English" section to `README.md`. Cover:
  - the daily flow (edit PT → `/translate-pt-en` → review → `translate:stamp -- --reviewed` → PR);
  - `translate:status`;
  - editing EN by hand.
- [X] T032 [P] Update `sdd-steps.md` (Spec 003 section and daily use) with the clarified behavior:
  - per-file confirmation for reviewed files;
  - per-file JSON status;
  - sidecars;
  - `--stale` PDF.
- [X] T033 [P] Bump `VERSION` and the `package.json` version to 0.3.0. Add the CHANGELOG 0.3.0 entry, including
  Constitution amendment 2.1.0.
- [X] T034 Run the quickstart AI scenarios 4 and 7 with `/translate-pt-en` on a throwaway test post, and scenario 6
  with `cv:pdf -- --stale`. Record the results in this file, then revert the test content. Scenario 5 needs the
  owner's own answers, so it is an owner task below.
  - **Results (2026-12-20)**:
    - **Scenario 4**: a throwaway draft `teste-traducao` (code block, inline command, link, `<details>` block) went
      from `missing` to `en.mdx` written as `auto` and stamped. `translate:status` 6/6 `ok`, `content:check` and
      `cv:check` passed.
    - **Scenario 3**: changing the link target in EN made the stamp refuse ("URL #1 differs"), with the frontmatter
      untouched and exit code 1.
    - **Scenario 6**: a one-character change to `content/cv/en.json` made `cv:check` fail for EN only.
      `cv:pdf -- --stale` rewrote only `public/cv-en.pdf` and the hash file; `public/cv-pt.pdf` stayed
      byte-identical, and `cv:check` passed.
    - **Scenario 7**: with everything `ok`, step 2 of the skill stops ("nothing to translate").
    - All test content was reverted.
- [X] T035 Run all gates and fix regressions:
  - `npm run lint`, `npm run typecheck`, `npm test`;
  - `npm run content:check`, `npm run translate:status -- --ci`, `npm run cv:check`;
  - `npm run build`, `npm run check:static`;
  - `npm run test:e2e -- --workers 2`.
  - **Results (2026-12-20)**:
    - lint, typecheck, 166/166 unit tests, `content:check`, `translate:status --ci`, `cv:check`, build and
      `check:static` (11 routes) passed.
    - e2e: 100/101 passed. `blog-filters.spec.ts:42` (fast tag click + year change, then Back) failed in both full
      runs, but passed 40/40 when run alone with `--repeat-each 5`.
    - This feature changes no UI or route code, so the failure is a timing flake of the Spec 002 filters under
      parallel load.

---

## Owner tasks (outside the code; before merge)

- [x] O001 Run quickstart scenario 5 yourself: with a one-bullet edit in `content/cv/pt.json`, run
  `/translate-pt-en`, answer **no** (file unchanged, still `stale`), then run it again and answer **yes** (only the
  changed bullet differs, sidecar `auto`). Revert the edit afterwards.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: no dependencies.
- **Foundational (Phase 2)**: depends on Setup. It blocks every story.
- **US1 (Phase 3)**: depends on Foundational. T015 (baseline) must land before any change to `content:check`
  reaches `main`.
- **US2 (Phase 4)**: depends on US1 (`status.ts`, `stamp.ts`).
- **US3 (Phase 5)**: depends on US2 (stamp default mode, `SKILL.md`).
- **US4 (Phase 6)**: depends on US1 only. It can run in parallel with US2/US3.
- **US5 (Phase 7)**: depends on Foundational only for the code (T028–T029). T030 depends on T021.
- **Polish (Phase 8)**: after all stories.

### Within Each Story

- Tests first, confirmed failing.
- `src/lib/translation/*` before the `scripts/*` wrappers.
- `stamp.ts` and `scripts/translate-stamp.ts` are edited in order: T014 → T020 → T023, never in parallel.
- `tests/unit/translation-stamp.test.ts` is edited in order: T010 → T017 → T022.

### Parallel Opportunities

- T002 can run alongside T001.
- T003, T005 and T006 can run in parallel.
- T008, T009 and T010 can run in parallel.
- T016 and T017 can run in parallel.
- US4 (T025–T027) and US5 (T028–T029) can run alongside US2/US3.
- T031, T032 and T033 can run in parallel.

## Parallel Example: User Story 1

```text
T008 tests/unit/translation-status.test.ts
T009 tests/unit/content-check.test.ts
T010 tests/unit/translation-stamp.test.ts (--baseline cases)
```

## Implementation Strategy

### MVP First (User Story 1)

Phases 1–3 give an accurate status list and the metadata baseline. That is already useful for translating by hand.

### Incremental Delivery

1. US1: status + baseline.
2. US2: stamp + skill (the time saver).
3. US3: reviewed protection (constitution).
4. US4 + US5: CI report and CV PDF.
5. Polish: docs, version, manual AI validation, gates.

## Notes

- The AI never writes `sourceHash`. Only `translate:stamp` does.
- PT files are never modified by any script or by the skill.
- Commit after each phase. No Co-Authored-By trailers (owner rule).
