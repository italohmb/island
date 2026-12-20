---
description: "Task list for 002-blog-mdx"
---

# Tasks: Bilingual Blog (archive listing, posts, RSS)

**Input**: Design documents from `/specs/002-blog-mdx/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md),
[data-model.md](data-model.md), [contracts/](contracts/), [quickstart.md](quickstart.md)

**Tests**: Included. The spec requires them (FR-031, FR-032), and constitution Principle VII requires tests for
every behavior change. Within each story, write the tests first and confirm they fail before implementing.

**Organization**: Tasks are grouped by user story so each story can be implemented and tested on its own.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: US1–US6 from spec.md
- Paths are relative to the repository root (single Next.js project, see plan.md)

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Dependencies, styles and test plumbing

- [X] T001 Add dependencies with exact versions to `package.json`.
  - Runtime: `@mdx-js/mdx`, `gray-matter`, `remark-gfm`, `rehype-slug`, `rehype-autolink-headings`,
    `rehype-pretty-code`, `shiki`, `remark-parse`, `remark-mdx`, `remark-rehype`, `rehype-stringify`,
    `@vercel/analytics`.
  - Dev: `@tailwindcss/typography`.
  - Do not add `next-mdx-remote`, `reading-time` or `feed` (research R1, R7, R8).
- [X] T002 [P] Register `@plugin "@tailwindcss/typography"` in `src/styles/globals.css`.
  - Map `prose` colors to the tokens `--fg`, `--muted`, `--accent`, `--border` in both themes (research R4).
- [X] T003 [P] Add Shiki dual-theme CSS to `src/styles/globals.css`.
  - `html.dark` and the `prefers-color-scheme: dark` no-class fallback switch code tokens to `--shiki-dark`
    (research R3).
- [X] T004 [P] Create build-time environment helpers in `src/lib/blog/env.ts`: `postsDir()`, `showDrafts`,
      `isVercel`, `isPreview` (contracts/scripts.md, research R9–R11).
  - `postsDir()` reads `ISLAND_POSTS_DIR` and defaults to `content/posts`.
  - `showDrafts` is `VERCEL_ENV === "preview" || NODE_ENV === "development"`.
  - `isVercel` is `VERCEL === "1"`.
- [X] T005 [P] Create test fixtures in `tests/fixtures/posts/` and `tests/fixtures/tags.json` (research R11).
  - About 8 posts in PT and EN, spread over 2025–2026 across several months.
  - Overlapping tags.
  - Two posts on the same date.
  - One EN with `translationStatus: auto`.
  - One draft.
  - One with a fenced code block, an image (`public/blog/<fixture-slug>/…` with alt text) and subheadings.
  - One with a very long title and many tags.
- [X] T006 Make the fixtures the posts and tags source for test builds.
  - Wire `ISLAND_POSTS_DIR=tests/fixtures/posts` into `playwright.config.ts` (webServer env).
  - Single rule: the tags file is `<parent folder of the posts dir>/tags.json`, so `content/posts` → `content/tags.json`
    and `tests/fixtures/posts` → `tests/fixtures/tags.json`.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Schemas, loader and shared helpers that every story uses

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

### Tests for Foundational

- [X] T007 [P] Unit tests for the tag and frontmatter schemas in `tests/unit/blog-schemas.test.ts`.
  - Cover valid PT/EN frontmatter, unknown key, YAML `Date` normalization, summary over 200 chars or multi-line,
    PT not `source`, EN `source`, malformed `sourceHash`, invalid `audioUrl`, bad tag id.
- [X] T008 [P] Unit tests for the loader in `tests/unit/blog-load.test.ts`.
  - Default sort (date desc, title, slug).
  - Derived `year`/`month`/`url`.
  - Drafts excluded unless `showDrafts`.
  - Previous/next neighbors at the ends of the list.
- [X] T009 [P] Unit tests in `tests/unit/reading-time.test.ts` and `tests/unit/source-hash.test.ts`.
  - Reading time: code and JSX excluded, minimum 1.
  - Source hash: CRLF vs LF gives the same hash; title, summary or body changes give a new hash.

### Implementation for Foundational

- [X] T010 Add `TagsSchema` to `src/lib/content/schemas.ts` (data-model.md `Tag.identifier`, `Tag.pt`, `Tag.en`).
- [X] T011 Add `PostFrontmatterPtSchema` and `PostFrontmatterEnSchema` to `src/lib/content/schemas.ts`.
  - Fields (data-model.md): `Post version.title`, `Post version.date`, `Post version.summary`,
    `Post version.tags`, `Post version.published`, `Post version.translationStatus`, `Post version.sourceHash`,
    `Post version.audioUrl`.
  - Use only relative imports and erasable TypeScript syntax, as the file header requires.
- [X] T012 [P] Implement `readingMinutes(body)` in `src/lib/blog/reading-time.ts` (data-model.md
      `Post version.readingMinutes`, research R7).
- [X] T013 [P] Implement `sourceHash({ title, summary, body })` in `src/lib/blog/source-hash.ts`
      (contracts/content-schemas.md "sourceHash definition", research R14).
- [X] T014 Implement the posts loader in `src/lib/blog/load.ts`.
  - Read `postsDir()` and parse each version with `gray-matter` plus the schemas.
  - Attach the derived fields data-model.md `Post version.readingMinutes`, `Post version.year`, `Post version.month`,
    `Post version.url` and `Post version.isDraft`, then sort (research R13).
  - Export `getPosts(locale)`, `getPost(locale, slug)`, `getNeighbors(locale, slug)`, `getTags()`,
    `getPostSlugs()`.
  - Apply the `showDrafts` visibility (data-model.md "Visibility by environment").
- [X] T015 [P] Create the shared MDX plugin config in `src/lib/blog/mdx.ts`.
  - `remark-gfm`, `rehype-slug`, `rehype-autolink-headings` (append, localized hidden label) and
    `rehype-pretty-code` with `github-light` / `github-dark` (research R3, R5).
- [X] T016 Extend `buildPageMetadata` in `src/lib/seo/metadata.ts` (research R15, contracts/routes.md "Head
      metadata").
  - Add the RSS alternate (`alternates.types`) for the page locale on every page.
  - Add optional `article` fields (`publishedTime`, `tags`) and the Twitter `summary` card.
  - Add `robots: noindex` when `isPreview`.
  - Update `tests/unit/metadata.test.ts`.
- [X] T017 [P] Add the PT and EN UI strings to `messages/pt.json` and `messages/en.json`.
  - Covers blog, filters, order, empty state, no posts, draft badge, automatic-translation notice, reading time,
    previous/next, section-anchor label, recent posts, RSS link, feed description, month names via `Intl`.
  - Remove `blog.comingSoon`.

**Checkpoint**: Loader, schemas and helpers pass unit tests. User stories can start.

---

## Phase 3: User Story 1 - Read a post in either language (Priority: P1) 🎯 MVP

**Goal**: Published posts have their own page in PT and EN with long-form typography, highlighting, anchors, SEO,
the automatic-translation notice, previous/next links and no empty audio area.

**Independent Test**: With fixtures, open `/pt/blog/<slug>` and check the following.

- Typography, code in both themes and heading anchors.
- The language switch goes to `/en/blog/<slug>`.
- Previous/next links, with none at the ends.
- The `auto` notice appears only on the `auto` EN fixture.
- Canonical and hreflang are correct.

### Tests for User Story 1

- [X] T018 [P] [US1] E2E tests in `tests/e2e/post.spec.ts` (contracts/routes.md "Post page markup contract").
  - Header fields and `<time datetime>`.
  - Code block readable after a theme toggle.
  - Heading anchor navigates to its section.
  - Language switch keeps the slug, query and hash.
  - Previous/next `rel` links, omitted at the ends.
  - `[data-auto-translation]` only on the `auto` EN.
  - No audio element.
  - Unknown slug shows the localized 404.
- [X] T019 [P] [US1] Extend `tests/e2e/seo.spec.ts` for a post page.
  - Canonical, hreflang `pt-BR`/`en`/`x-default` → PT.
  - `og:type=article`, `article:published_time`, Twitter card, RSS alternate link.
- [X] T020 [P] [US1] Extend `tests/e2e/a11y.spec.ts` to scan a post page with a code block in both themes and both
      locales.

### Implementation for User Story 1

- [X] T021 [P] [US1] Implement `src/components/blog/PostBody.tsx`.
  - Evaluate MDX with `@mdx-js/mdx` `evaluate()` and the `src/lib/blog/mdx.ts` plugins (research R1).
  - Map `img` to `next/image`, with dimensions read via `sharp` at build time (research R6).
  - Wrap the body in `prose`.
- [X] T022 [P] [US1] Implement `src/components/blog/PostHeader.tsx` (contracts/routes.md).
  - Title, localized date (`Intl.DateTimeFormat` from data-model.md `Post version.date`), reading time, tag
    labels.
  - `[data-auto-translation]` notice when `Post version.translationStatus` is `auto`.
  - `[data-draft]` badge.
  - Audio slot that renders nothing without `Post version.audioUrl` (FR-025).
- [X] T023 [P] [US1] Implement `src/components/blog/PostNav.tsx`: `<nav>` with `rel="prev"` (older) and `rel="next"`
      (newer) links showing titles, omitted at the ends (FR-024).
- [X] T024 [US1] Create `src/app/[locale]/blog/[slug]/page.tsx`.
  - `generateStaticParams` over locales × `getPostSlugs()`, `dynamicParams = false`, `setRequestLocale`.
  - `generateMetadata` via `buildPageMetadata`: path `/blog/<slug>`, `type: article`.
  - Compose `PostHeader`, `PostBody` and `PostNav`.
- [X] T025 [US1] Update `scripts/check-static.ts` to expect every post page from `getPostSlugs()` (same
      `ISLAND_POSTS_DIR`) in both locales (contracts/scripts.md).

**Checkpoint**: Post pages work and are tested on their own (MVP).

---

## Phase 4: User Story 2 - Browse the archive and find posts (Priority: P1)

**Goal**: `/pt/blog` and `/en/blog` show the archive grouped by year and month with counts, plus tag (AND), year
and month filters and an order toggle. Filter state lives in the URL with history, there is an empty state, and the
page works without JavaScript.

**Independent Test**: With fixtures, follow the quickstart.md §3 listing rows (filters, order, shared URL, Back,
empty state, no JavaScript).

### Tests for User Story 2

- [X] T026 [P] [US2] Unit tests for `src/lib/blog/archive.ts` in `tests/unit/archive.test.ts`.
  - Parse the URL parameters (data-model.md `Filter state.tag`, `Filter state.year`, `Filter state.month`,
    `Filter state.order`), ignoring invalid values and a month without a year.
  - AND matching across tags.
  - Year and month filters.
  - Grouping with counts.
  - Reversal of groups and entries for `oldest`.
  - Serializing the state back to a query, omitting the default `order`.
  - Performance: 200 entries filtered and grouped in under 10 ms in Node. This is a proxy for SC-003 (under 100 ms
    on a mid-range phone), leaving a 10× margin for slower devices and rendering.
- [X] T027 [P] [US2] Unit tests for the no-posts case in `tests/unit/no-posts.test.ts`.
  - Loader with no posts folder returns no posts or slugs; the archive has no groups; the RSS builder with zero
    items produces a valid channel (edge case "No published posts").
  - Page-level rendering (`[data-no-posts]` on the Blog, no Home section) was verified on a real-content build,
    where the first post is still a draft.
- [X] T028 [P] [US2] E2E tests in `tests/e2e/blog-list.spec.ts`.
  - Grouped default listing with counts.
  - Line content and whole-line link.
  - JavaScript disabled shows the full list in default order.
  - With fixtures, `[data-no-posts]` is absent. The no-posts state itself is tested in T027.
- [X] T029 [P] [US2] E2E tests in `tests/e2e/blog-filters.spec.ts`.
  - Two tags give the AND result and the URL `?tag=a&tag=b`.
  - Year and month filters.
  - Order `oldest` reverses groups.
  - Status region announces the count.
  - Shared URL in a new page reproduces the result.
  - Back restores the previous state.
  - Empty state and "Clear filters" go to `/pt/blog`.
  - Language switch keeps the filters.
  - Invalid params are ignored.

### Implementation for User Story 2

- [X] T030 [US2] Implement the pure module `src/lib/blog/archive.ts`.
  - Filters: data-model.md `Filter state.tag`, `Filter state.year`, `Filter state.month` and `Filter state.order`.
  - Entries: data-model.md `Listing index entry.slug`, `.title`, `.date`, `.year`, `.month`, `.readingMinutes`,
    `.tags`, `.summary`, `.isDraft`.
  - Groups: data-model.md `Archive group.year`, `Archive group.months`, `Archive group.count`.
  - `parseFilters(searchParams, knownTags)`, `applyFilters`, `groupArchive(entries, order)` and
    `toQuery(state)`.
- [X] T031 [P] [US2] Implement `src/components/blog/PostEntry.tsx`.
  - One `<article data-slug>` with a single link wrapping title, `<time>`, reading time, tag labels, one-line
    summary and the draft badge.
  - Wraps on 320 px screens (edge case).
- [X] T032 [US2] Implement `src/components/blog/ArchiveList.tsx` (server-safe).
  - Render year and month sections with counts (`data-year`, `data-month`) and localized month names.
  - Render `[data-no-posts]` when there are no entries.
- [X] T033 [US2] Implement the client component `src/components/blog/BlogFilters.tsx`.
  - `useSearchParams()` → `parseFilters`; filtered `ArchiveList`.
  - Tag toggles with `aria-pressed`, labeled year and month selects (month enabled only with a year), order toggle.
  - `role="status"` result count.
  - `[data-empty-state]` with "Clear filters".
  - `router.push("?…", { scroll: false })` on every change (research R2, FR-018).
- [X] T034 [US2] Replace `src/app/[locale]/blog/page.tsx` with the archive page.
  - Build the listing index from `getPosts(locale)` and `getTags()`.
  - Render `<Suspense fallback={<ArchiveList …default order />}>` with `<BlogFilters index tags />` inside.
  - Keep `generateMetadata`.
  - Update `tests/e2e/navigation.spec.ts`, which asserted "coming soon".

**Checkpoint**: The listing and filters work and are tested. Post pages from US1 open from the lines.

---

## Phase 5: User Story 3 - The owner publishes safely in two languages (Priority: P2)

**Goal**: `content:check` and `prebuild` reject every invalid post or tag with a message naming the slug or file. Drafts are
hidden in production and badged in previews. The first real post exists.

**Independent Test**: Run the quickstart.md §1 commands. A PT post without EN fails naming the slug, an invalid
field fails naming the file and field, and a draft is absent from a production build.

### Tests for User Story 3

- [X] T035 [P] [US3] Unit tests in `tests/unit/content-check.test.ts` for posts and tags, using temporary content
      folders.
  - One test per error in contracts/content-schemas.md "Validation" items 1–9.
  - Must include "PT post without EN fails naming the slug" (FR-032).
  - The stale `sourceHash` warning does not fail.
  - `--release` fails with no published post.
- [X] T036 [P] [US3] E2E test in `tests/e2e/drafts.spec.ts`. The draft fixture is absent from the listing, Home,
      the RSS feeds and previous/next links, and its URL returns 404, in the production-mode build.

### Implementation for User Story 3

- [X] T037 [US3] Extend `src/lib/content/check.ts` with the posts and tags checks (contracts/content-schemas.md
      "Validation").
  - Slug format; PT/EN pair; schemas; equal `Post version.published`, `Post version.date` and tag set.
  - Known tags; EN `Post version.sourceHash` present (prints the expected hash) and stale-hash warning.
  - Image alt, path and file existence.
  - MDX compile with line and column.
  - Apply the denylist to post bodies.
  - `--release` requires at least one published post.
  - Honor `ISLAND_POSTS_DIR`.
- [X] T038 [US3] Print warnings separately from errors in `scripts/check-content.ts` and keep exit code 0 for
      warnings only.
- [X] T039 [P] [US3] Create `content/tags.json` with the tags of the first post.
  - Proposed: `pessoal` (Pessoal/Personal) and `ilha` (Ilha/Island); the owner confirms in review.
- [X] T040 [US3] Create `content/posts/hello-world/pt.mdx` from `specs/002-blog-mdx/first-post.pt.md`.
  - Copy the body verbatim, without the `### Hello World!` heading, which becomes the title.
  - Frontmatter: `title: "Hello World!"`, `date: 2026-12-18` and a proposed one-line `summary`.
  - `tags: [pessoal, ilha]`, `published: false`, `translationStatus: source`.
  - Fix no wording: the owner already approved the two typo fixes in the source file. The missing final period
    is left as written unless the owner says otherwise.
- [X] T041 [US3] Create `content/posts/hello-world/en.mdx` with a faithful English translation of the PT post (same
      tone, first person).
  - `translationStatus: reviewed` only after the owner approves it; until then use `auto`.
  - `sourceHash` from `src/lib/blog/source-hash.ts`.
  - Same date, tags and `published: false`.
- [X] T042 [US3] Add the "Draft" badge visibility rule to the listing and post pages through the loader's `isDraft`
      (FR-006a).
  - Verify on a local `next dev` with the fixtures that drafts show the badge.

**Checkpoint**: The content rules are enforced, and the first post exists as a draft.

---

## Phase 6: User Story 4 - Recent posts on Home (Priority: P2)

**Goal**: Home shows the five newest posts of the current language and a link to the Blog, and hides the section when there are
none.

**Independent Test**: With fixtures, open `/en` and see the five newest EN posts, newest first, each opening its post,
plus the Blog link.

- [X] T043 [P] [US4] E2E test in `tests/e2e/home-recent.spec.ts`.
  - Five entries in order with title and date, each opening its post, plus the Blog link, in both locales.
- [X] T044 [US4] Implement `src/components/blog/RecentPosts.tsx` and render it in `src/app/[locale]/page.tsx`
      (FR-026; the section is hidden when there are no posts).
  - Update `tests/e2e/navigation.spec.ts` if it asserted "no post list" from Spec 001 FR-014.

**Checkpoint**: Home lists recent writing.

---

## Phase 7: User Story 5 - Follow the Blog via RSS (Priority: P3)

**Goal**: Valid RSS 2.0 feeds per locale with the full post HTML, autodiscovery on every page, and a visible link.

**Independent Test**: Fetch both feeds, check that they validate with full content and absolute URLs, and find
autodiscovery in page heads.

- [X] T045 [P] [US5] Unit tests in `tests/unit/rss.test.ts`.
  - XML escaping, CDATA safety (`]]>` split), RFC 822 dates.
  - Absolute links and images, plain `<pre><code>`, dropped unknown JSX.
  - Channel fields and newest-first order (data-model.md "Feed").
- [X] T046 [P] [US5] E2E test in `tests/e2e/rss.spec.ts`.
  - Both feeds return `application/rss+xml` with items equal to the published fixtures (no drafts).
  - `content:encoded` contains body HTML.
  - Every page has the locale's autodiscovery link, and the Blog page has the visible RSS link.
- [X] T047 [US5] Implement `src/lib/blog/rss.ts` (research R8).
  - The MDX → HTML unified pipeline: `remark-parse`, `remark-mdx`, `remark-gfm`, `remark-rehype`, absolute-URL
    rewrite, `rehype-stringify`.
  - The typed RSS 2.0 builder with `content:encoded`, covering data-model.md `Feed.channel` (title, description,
    link, language, lastBuildDate) and `Feed.item` (title, link, guid, pubDate, description, content:encoded,
    category).
- [X] T048 [US5] Create `src/app/[locale]/rss.xml/route.ts`.
  - `dynamic = "force-static"`, `generateStaticParams` for both locales, `dynamicParams = false`.
  - Content type header.
  - Add the visible RSS link to the Blog page in `src/app/[locale]/blog/page.tsx`.
- [X] T049 [US5] Add `/pt/rss.xml` and `/en/rss.xml` to the expected routes in `scripts/check-static.ts`.

**Checkpoint**: Feeds are static and valid.

---

## Phase 8: User Story 6 - The owner sees how many people visit (Priority: P3)

**Goal**: Cookie-free Vercel Web Analytics on Vercel builds only, inert locally and in CI.

**Independent Test**: The local or CI build has no analytics script. A Vercel preview loads
`/_vercel/insights/script.js` and sets no cookie.

- [X] T050 [P] [US6] E2E assertion in `tests/e2e/analytics.spec.ts`.
  - The CI build has no `/_vercel/insights` script request and no console errors.
  - No cookies are set on Home, Blog or a post.
- [X] T051 [US6] Render `<Analytics />` from `@vercel/analytics/next` in `src/components/site/DocumentShell.tsx` only
      when `isVercel` (research R9, FR-029, FR-030).

**Checkpoint**: Analytics ready; the owner enables it in the Vercel dashboard.

---

## Phase 9: Polish & Cross-Cutting Concerns

- [X] T052 Update `.github/workflows/ci.yml` (contracts/scripts.md "CI").
  - `build-and-e2e`: `ISLAND_POSTS_DIR=tests/fixtures/posts` for `build`, `check:static` and `test:e2e`.
  - `lighthouse`: builds with fixtures.
- [X] T053 [P] Add `/pt/blog/<fixture-with-code-and-image>` and `/en/blog/<fixture-with-code-and-image>` to
      `lighthouserc.json`.
- [X] T054 Run Lighthouse and axe locally on Blog and post pages in both themes.
  - Fix any contrast or Best Practices issue (e.g. swap the Shiki theme pair per research R3) without lowering
    thresholds.
- [X] T055 [P] Bump `VERSION` to 0.2.0 and add the 0.2.0 entry to `CHANGELOG.md`.
  - Blog, RSS, analytics, tags; `next-mdx-remote` → `@mdx-js/mdx`.
  - Update `tests/unit/version.test.ts` if it pins the version.
- [X] T056 [P] Update `README.md` with how to write a post.
  - Folder and frontmatter, tags in `content/tags.json`, images in `public/blog/<slug>/`, `sourceHash` message,
    drafts on previews.
- [X] T057 Validate both RSS feeds of the PR preview with the W3C Feed Validator (validator.w3.org/feed) and record
      the result (zero errors) in the PR description (SC-007).
- [X] T058 Run the full quickstart.md validation (§1–§4).
  - `lint`, `typecheck`, `test`, `content:check`; build with fixtures, `check:static`, `test:e2e`, `lighthouse`;
    `cv:check` unchanged.

---

## Owner tasks (outside the code; required before merge to main)

- [ ] Review `content/posts/hello-world/pt.mdx`.
  - Decide on the missing final period in the last sentence (the two typo fixes are already applied).
  - Confirm the title, summary, date and tags.
- [ ] Review the EN translation. Approve it so `translationStatus` becomes `reviewed`, or keep it `auto` so the
      notice is shown.
- [ ] Set `published: true` in both files. The `content-ready` job turns green.
- [ ] Enable Web Analytics in the Vercel project dashboard.
- [ ] After merge: tag `v0.2.0`, close issue #6 and move it to Done in the "Island" project.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: no dependencies.
- **Foundational (Phase 2)**: depends on Setup and blocks every story.
- **US1 (Phase 3)** and **US2 (Phase 4)**: both P1. They depend only on Foundational and can run in parallel. US2
  lines link to US1 pages, but the listing works and is testable without them.
- **US3 (Phase 5)**: depends on Foundational. T042 touches components from US1 and US2, so run it after them.
- **US4 (Phase 6)**: depends on Foundational only.
- **US5 (Phase 7)**: depends on Foundational. T048's visible link touches the US2 page, so run it after T034.
- **US6 (Phase 8)**: independent after Setup.
- **Polish (Phase 9)**: after the stories it validates.

### Within Each Story

- Tests first, and they must fail before implementation.
- Pure modules (`src/lib/blog/*`) before components, and components before pages.
- `check-static.ts` edits (T025, T049) touch the same file, so run them in sequence.

### Parallel Opportunities

- Setup: T002–T005 in parallel.
- Foundational: T007–T009 (tests), then T012, T013, T015 and T017 in parallel. T010 → T011 → T014 in sequence (same
  schema file, then the loader).
- US1 and US2 phases in parallel by different people or agents.
- Inside stories: test tasks marked [P] together; T021–T023 together; T031 alongside T030.

---

## Parallel Example: User Story 1

```text
Task: "E2E tests in tests/e2e/post.spec.ts"            (T018)
Task: "Extend tests/e2e/seo.spec.ts for a post page"   (T019)
Task: "Extend tests/e2e/a11y.spec.ts for a post page"  (T020)
then
Task: "PostBody.tsx"   (T021)
Task: "PostHeader.tsx" (T022)
Task: "PostNav.tsx"    (T023)
```

## Parallel Example: User Story 2

```text
Task: "Unit tests for archive.ts"   (T026)
Task: "E2E blog-list.spec.ts"        (T028)
Task: "E2E blog-filters.spec.ts"     (T029)
then
Task: "archive.ts"     (T030)
Task: "PostEntry.tsx"  (T031)
```

---

## Implementation Strategy

### MVP First (User Story 1)

1. Phase 1 and Phase 2.
2. Phase 3 (US1): post pages with fixtures.
3. Stop and validate with the US1 independent test.

### Incremental Delivery

1. US1 → post pages.
2. US2 → archive listing and filters (the Blog is usable).
3. US3 → content rules and the first post as a draft.
4. US4 → Home recent posts.
5. US5 → RSS.
6. US6 → analytics.
7. Polish → CI, Lighthouse, version 0.2.0, README.
8. Owner tasks → publish the first post and merge.

## Notes

- Never edit the owner's text beyond moving it into the post file. Report possible typos instead (T040).
- Keep every public route prerendered. If `check:static` fails, fix the cause; never relax the check.
- Commit messages carry no co-author trailer.
