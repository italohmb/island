# Implementation Plan: PT → EN Translation Workflow

**Branch**: `003-translation-pt-en` | **Date**: 2026-12-19 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/003-translation-pt-en/spec.md`

## Summary

The owner writes in Portuguese. English is produced on demand by a project skill, `/translate-pt-en`, run in Claude
Code with the owner's subscription. Deterministic scripts frame the skill:

- **`translate:status`** lists every translatable item as `missing`, `stale`, `ok` or `orphan`. It compares a hash
  of the PT with the `sourceHash` stored with the EN.
- **`translate:stamp`** validates an EN item and only then writes its hash. Validation covers schema, MDX, parity and
  a preservation check for code, URLs, JSX and JSON structure. The script can also mark items as reviewed and write
  the one-time baseline.

Where the metadata lives:

- **Posts** keep it in their EN frontmatter, with the Spec 002 hash unchanged.
- **JSON items** (UI, CV, profile, About) get a sidecar `en.meta.json` with one hash and one status per file.

How reviewed files are protected:

- A `reviewed` file is retranslated only after the owner confirms that file (Constitution v2.1.0).
- In stale JSON files, the skill changes only the entries whose PT changed.

CI runs `translate:status --ci`: it fails on `missing` and warns on `stale`. The EN CV PDF is regenerated only when it
is out of date (`cv:pdf --stale`). Nothing in CI, the build or the deploy calls an AI.

## Technical Context

**Language/Version**: TypeScript (strict) on Node.js 26 LTS (`.nvmrc`). Scripts run with `node` type stripping, as
the existing scripts do.

**Primary Dependencies**:

- Existing, reused: Zod 4, `gray-matter` + `js-yaml` (frontmatter), `remark-parse` + `remark-mdx` + `remark-gfm` +
  `unified` (preservation check), `@mdx-js/mdx` (compile check), Playwright (CV PDF).
- No new runtime or dev dependency.
- Translator: Claude Code with the owner's Pro/Max subscription. It is not a project dependency, and the build never
  needs it.

**Storage**: Versioned files only. EN post frontmatter, plus four new sidecars (`messages/en.meta.json`,
`content/{cv,profile,about}/en.meta.json`).

**Testing**:

- **Vitest**:
  - hash canonicalization;
  - item registry and classification, with temp-dir fixtures;
  - stamp (frontmatter edit keeps other bytes, refusals, `--reviewed`, `--baseline`);
  - the preservation check on posts and JSON;
  - `--ci` exit codes and annotations;
  - `content:check` sidecar rules.
- **Manual**: the AI steps follow [quickstart.md](quickstart.md). The existing e2e, Lighthouse and CV PDF checks
  must keep passing.

**Target Platform**: The owner's machine (Claude Code, Node 26) and GitHub Actions (status only). The site output on
Vercel is unchanged.

**Project Type**: Content tooling (CLI scripts + an agent skill) inside the existing Next.js project.

**Performance Goals**: `translate:status` finishes in under 5 s for about 200 posts plus the JSON items (SC-001).

**Constraints**:

- Zero AI calls and zero credentials in CI, the build and the deploy.
- The hash is written only by a script.
- `reviewed` files are never rewritten without per-file confirmation.
- Content-file shapes are unchanged.
- PT files are never modified by the tooling.

**Scale/Scope**: Today there are 1 post and 4 JSON items (about 160 strings). The design is sized for about 200 posts.
There is one owner.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | How this plan complies | Status |
|---|---|---|
| I. Zero cost on Hobby | Translation runs locally in Claude Code with the subscription. No API key, no paid service. CI and Vercel only read committed EN files. `cv:pdf` stays local (R1, R9) | ✅ |
| II. Bilingual, PT source (v2.1.0) | PT is the only source and the tooling never edits it. Every EN item carries `sourceHash` + `translationStatus` (frontmatter or sidecar). Reviewed files are retranslated only after per-file owner confirmation, otherwise they are only flagged as stale (R6, R8) | ✅ |
| III. Simplicity & a11y | No UI change. The automatic-translation notice stays on posts only (FR-021) | ✅ |
| IV. Typed content | The new `TranslationMetaSchema` is strict. `content:check`/`prebuild` validate the metadata of every item. The stamp script validates before writing (R6, R10) | ✅ |
| V. Single CV source | The CV data and the PDF pipeline are unchanged. `--stale` only narrows which locale is printed. The sidecars are not CV inputs (R3, R9) | ✅ |
| VI. Extensible, no excess | No new dependency. One registry derived from `CONTENT_FILES` (R4). The optional GitHub Action is deferred to #37 | ✅ |
| VII. Automated quality | Unit tests cover every deterministic rule, including the preservation check that makes SC-004 testable. CI gains the status step | ✅ |
| VIII. Versioning & flow | `VERSION` 0.2.0 → 0.3.0 (MINOR), a CHANGELOG entry, branch → PR → preview → `main`, tag `v0.3.0` after merge. The constitution amendment 2.1.0 ships in this PR | ✅ |

**Post-design re-check (after Phase 1)**: ✅ No violations.

- The design adds no runtime code, no route and no dependency.
- The only change to an existing behavior is `content:check`, which now also checks JSON metadata and warns on stale
  JSON items. The baseline step (FR-008) creates the sidecars in the same PR, so `main` never fails the check.

## Project Structure

### Documentation (this feature)

```text
specs/003-translation-pt-en/
├── plan.md              # This file
├── research.md          # Phase 0 (R1–R11)
├── data-model.md        # Phase 1
├── quickstart.md        # Phase 1
├── contracts/
│   ├── scripts.md         # translate:status, translate:stamp, content:check, cv:pdf --stale, CI
│   └── translate-skill.md # /translate-pt-en sections, guardrails, outcomes
├── checklists/requirements.md
└── tasks.md             # Phase 2 (/speckit-tasks)
```

### Source Code (repository root)

```text
.agents/skills/translate-pt-en/SKILL.md   # NEW translation guide + procedure (exposed via .claude/skills)

messages/en.meta.json                     # NEW sidecar (baseline: reviewed)
content/cv/en.meta.json                   # NEW sidecar
content/profile/en.meta.json              # NEW sidecar
content/about/en.meta.json                # NEW sidecar

src/lib/
├── translation/
│   ├── hash.ts          # NEW canonical JSON hash; re-exports the post sourceHash
│   ├── items.ts         # NEW registry: posts + perLocale CONTENT_FILES → items
│   ├── status.ts        # NEW classify items (missing/stale/ok/orphan), read metadata
│   ├── preserve.ts      # NEW preservation check (MDX AST + JSON structure)
│   └── stamp.ts         # NEW validate-then-stamp, --reviewed, --baseline, frontmatter line edit
├── blog/source-hash.ts  # unchanged (post hash definition)
└── content/
    ├── files.ts         # NEW CONTENT_FILES (moved from check.ts; avoids a check ↔ translation import cycle)
    ├── schemas.ts       # + TranslationMetaSchema
    └── check.ts         # uses translation/status for metadata errors and stale warnings (all kinds)

scripts/
├── translate-status.ts  # NEW CLI (--ci, --json)
├── translate-stamp.ts   # NEW CLI (--reviewed, --baseline)
└── generate-cv-pdf.ts   # + --stale

tests/unit/
├── helpers/temp-repo.ts
├── translation-hash.test.ts
├── translation-items.test.ts
├── translation-status.test.ts
├── translation-stamp.test.ts
├── translation-preserve.test.ts
└── content-check.test.ts             # + sidecar rules

.github/workflows/ci.yml              # quality: + translate:status --ci
package.json                          # + translate:status, translate:stamp scripts; version 0.3.0
README.md                             # + "Translating to English" section
sdd-steps.md                          # daily-use flow, aligned with clarifications (per-file confirmation)
VERSION, CHANGELOG.md                 # 0.3.0
```

**Structure Decision**: The logic lives in `src/lib/translation/`, so `content:check` (also used by `prebuild`) and
the two new CLIs share one implementation. The CLIs are thin wrappers in `scripts/`, like the existing ones. The skill
is a single Markdown file in the existing skills folder.

## Complexity Tracking

No constitution violations to justify.
