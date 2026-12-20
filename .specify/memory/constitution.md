<!--
Sync Impact Report
==================
Version change: 2.0.0 → 2.1.0
Bump rationale: MINOR. Principle II gains an explicit, owner-confirmed exception to the
"never overwrite a reviewed translation" rule (Spec 003, clarification FR-011, option C).
Modified principles:
  - II. Bilingual, Portuguese as Source: automation may retranslate a reviewed translation whose
    PT source changed only after the owner confirms that file; otherwise it only flags it stale.
Templates: no change needed (plan/spec/tasks templates reference the constitution generically).
Follow-up: none.

Previous report (2.0.0):
Version change: 1.0.0 → 2.0.0
Bump rationale: MAJOR. The constitution was replaced in full. Every v1 principle was removed or
redefined in a backward-incompatible way. v1 governed a containerized microservice system. The
project is now a minimalist personal site (Home, Blog, About/CV), built in Orca and hosted at
zero cost on Vercel Hobby, so v1 obligations no longer apply.

Removed principles (v1 → none):
  - I. Microservices & Modular Architecture (bounded-context services, adapter ports per vendor)
  - II. Local-to-Cloud Parity, Containers & Kubernetes (Docker images, K8s manifests, Compose)
  - III. CI/CD & Production Readiness (image builds, immutable artifacts, manifest validation);
    VERSION/CHANGELOG/tag rule carried into new Principle VIII
  - IV. Observability by Default (Prometheus /metrics, JSON logs, Grafana dashboards-as-code)
  - V. Actionable Failure Alerting (alert rules, notification channels, runbooks)
  - VI. Automated Testing & Bug-Hunting Gate; "behavior change adds/updates tests" carried into
    new Principle VII; integration-with-containers and bug-hunt PR record removed
  - VII. Code Standards, Documentation & PR Artifacts (release architecture docs,
    five-section PR summary); lint carried into new Principle VII

New principles:
  - I. Zero Cost on Vercel Hobby
  - II. Bilingual, Portuguese as Source
  - III. Visual Simplicity & Accessibility
  - IV. Typed Content, Validated at Build
  - V. Single Source for the CV
  - VI. Extensible Without Excess
  - VII. Automated Quality
  - VIII. Versioning & Flow

Removed sections:
  - System Quality Attributes (table tied to services, K8s, metrics, alerts)
  - Development Workflow & Quality Gates (v1 version: DoD with images, manifests, dashboards,
    runbooks, architecture docs; `dev` branch flow)

Added sections:
  - Platform & Content Constraints
  - Development Workflow & Quality Gates (rewritten: feature branches → main, previews, new DoD)

Governance: rewritten for the new principle set; amendment and SemVer policy kept.

Templates (not modified by this command; they read the constitution at runtime):
  ✅ .specify/templates/plan-template.md: "Constitution Check" now evaluates Principles I–VIII
  ✅ .specify/templates/spec-template.md: no conflicts
  ✅ .specify/templates/tasks-template.md: no conflicts; tasks follow the new DoD

Repository artifacts the constitution expects that do not exist yet (follow-up, not done here):
  - Root VERSION file and CHANGELOG.md (Principle VIII)
  - GitHub Actions CI workflow (Principle VII)
  - Content schemas, CV data source, PDF freshness check (Principles IV, V)

Deferred placeholders: none
-->

# Island Constitution

Island is a minimalist personal site with three areas: Home, Blog, and About/CV. It is built in
Orca, designed for long-term, low-effort maintenance, and hosted at zero cost on Vercel Hobby.
Library and framework choices are out of scope here; each feature plan records them.

## Core Principles

### I. Zero Cost on Vercel Hobby

- Public pages MUST be produced by static site generation (SSG) at build time.
- The site MUST NOT depend on a paid database, or on heavy runtime work in Serverless Functions.
  Heavy work includes PDF generation and on-demand translation. That work MUST happen at build
  time, in CI, or locally, and its output is committed or deployed as static files.
- Free tools and services MUST be preferred. A paid service MAY be used only if it is optional
  (the site builds, deploys, and serves its public pages without it) and the feature plan
  justifies it.

**Rationale**: Static output on the free tier keeps hosting cost at zero and removes runtime
failure modes, which suits a site that is maintained occasionally over many years.

### II. Bilingual, Portuguese as Source

- Portuguese (`pt`) is the source language and the default. English (`en`) is the second
  language.
- The root `/` MUST lead to `/pt`, or to the language the visitor saved earlier. The site MUST
  NOT detect language from the `Accept-Language` header.
- English MUST be kept at parity with Portuguese through files versioned in Git. Every
  translatable PT item has an EN counterpart.
- Translated files MUST carry translation-automation metadata, at least `sourceHash` (hash of the
  PT source it was translated from) and `translationStatus`. A changed `sourceHash` marks the
  translation as stale.
- Automation MUST NEVER overwrite a translation marked as human-reviewed on its own. It flags the
  translation as stale. It MAY retranslate it only after the owner explicitly confirms that file,
  in the same session, after seeing what changed in the PT source; without that confirmation the
  file stays untouched. The retranslated file is marked as automatic again and reaches `main`
  only through a reviewed PR.

**Rationale**: One source language and explicit routing keep behavior predictable and cacheable
as static pages. Versioned translations with hashes make drift visible without losing human edits.

### III. Visual Simplicity & Accessibility

- The design MUST be clean and typographic: content first, minimal decoration.
- The theme has exactly two states, light and dark. On the first visit it MUST follow the
  operating system preference. A button MUST toggle it, the choice MUST persist across visits,
  and the page MUST NOT flash the wrong theme while loading.
- Public pages MUST meet WCAG 2.x level AA and score Lighthouse >= 95 in every category
  (Performance, Accessibility, Best Practices, SEO).

**Rationale**: A simple, accessible design ages well, reads well on any device, and needs little
upkeep.

### IV. Typed Content, Validated at Build

- All content (blog posts, CV data, UI strings, in both languages) MUST have a schema.
- Content that does not match its schema, or a missing required translation, MUST fail the
  build. Invalid content MUST NOT reach production.

**Rationale**: Build-time validation catches content mistakes before visitors do, and schemas
document the shape of the content for future changes.

### V. Single Source for the CV

- The About/CV page and the downloadable CV PDFs (one per language) MUST derive from the same
  structured data.
- CI MUST fail when a PDF is out of date with that source.

**Rationale**: One source removes the classic drift between the web CV and the PDF.

### VI. Extensible Without Excess

- The post schema MUST allow future optional fields (for example `audioUrl`) to be added without
  breaking existing posts.
- The route structure MUST allow adding Route Handlers (for example a newsletter signup) without
  refactoring the core.
- Nothing is built before it is needed. A feature, abstraction, or dependency MUST be justified
  by a current requirement in the feature plan.

**Rationale**: Leave room to grow, but pay only for what is used today.

### VII. Automated Quality

- CI (GitHub Actions) MUST run on every PR and every push to `main`, and MUST run: lint,
  typecheck, build, and browser smoke tests.
- Smoke tests MUST cover at least: language switching, theme toggle and persistence, main
  routes in both languages, and the print layout.
- Every change in behavior MUST add or update tests. A bug fix MUST include a test that fails
  without the fix.
- A failing CI run MUST block merge.

**Rationale**: A site touched rarely needs automated checks that remember how it should behave.

### VIII. Versioning & Flow

- The repository root MUST have a `VERSION` file (SemVer `MAJOR.MINOR.PATCH`) and a
  `CHANGELOG.md` (Keep a Changelog format). Both MUST be updated for every release, and the
  release tag MUST equal `VERSION`.
- Work MUST happen on feature branches merged into `main` through a PR. Direct pushes to `main`
  are not allowed.
- `main` is production and deploys automatically to Vercel. Every PR MUST have a Vercel preview
  deployment.

**Rationale**: A small, predictable flow with traceable releases makes it easy to pick the
project back up after long pauses.

## Platform & Content Constraints

- **Hosting**: Vercel Hobby. The plan for any feature MUST confirm it stays within Hobby limits
  and adds no required paid service (I).
- **Rendering**: public pages are static. Runtime code is limited to optional Route Handlers
  that are light and need no paid storage (I, VI).
- **Languages**: `pt` (source, default) and `en`. URLs are prefixed by language (`/pt/...`,
  `/en/...`) (II).
- **Content**: lives in the repository as versioned files with schemas. No CMS or database is
  required to build or serve the site (I, IV).
- **Generated artifacts**: CV PDFs and translations are produced outside request handling, and
  CI checks that they are current (I, II, V).
- **Dependencies**: library names and versions belong in feature plans, not in this document.

## Development Workflow & Quality Gates

- **Spec-driven flow**: features go through specify → plan → tasks → implement. The plan's
  *Constitution Check* MUST evaluate Principles I–VIII. Violations MUST be justified in
  Complexity Tracking or resolved before implementation.
- **Definition of Done** for any change:
  1. Lint, typecheck, and build pass.
  2. Content schemas validate (IV), and translations are at parity or flagged stale (II).
  3. Tests are added or updated for behavior changes, and smoke tests pass (VII).
  4. CV PDFs are current with their source, if CV data changed (V).
  5. The PR preview was checked; accessibility and Lighthouse targets hold on touched pages (III).
- **Release gate**: `VERSION` bumped, `CHANGELOG.md` updated, release tag equals `VERSION` (VIII).
- **Branching**: feature branch → PR (with preview) → `main` (production).

## Governance

- This constitution overrides conflicting practices, templates, and guidance in this repository.
  Spec Kit templates and commands MUST read it and enforce it at the plan and review gates.
- **Amendments**: proposed through a PR that changes `.specify/memory/constitution.md`, with a
  rationale and a migration note when obligations change. The repository owner approves
  amendments.
- **Versioning policy** (SemVer for this document):
  - MAJOR: removing or redefining a principle in a backward-incompatible way.
  - MINOR: adding a principle or section, or materially expanding guidance.
  - PATCH: clarifications, wording, or typo fixes with no change in meaning.
- **Compliance review**: every PR review MUST check compliance with Principles I–VIII. Each
  release MUST pass the Release gate. Deviations MUST be documented in the PR with a
  justification; undocumented deviations block merge.
- **Periodic review**: the constitution SHOULD be revisited at each MAJOR or MINOR release of the
  site, to confirm the principles still fit.

**Version**: 2.1.0 | **Ratified**: 2026-12-16 | **Last Amended**: 2026-12-19
