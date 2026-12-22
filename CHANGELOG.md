# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this
project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.3.1] - 2026-12-22

### Fixed

- `cv:check` now also hashes the CV section labels and PDF title (`messages/{locale}.json`, `cv` key), the About page and the PDF generator script, so changing them marks the CV PDF as out of date. The PDFs were regenerated; only their creation dates changed.
- `translate:stamp` refuses a stale `reviewed` item unless `--confirm-reviewed` is passed for it, so the owner's confirmation is enforced by the script, not only by the skill (#39).
- `translate:stamp` keeps CRLF line endings when it edits post frontmatter; `.gitattributes` keeps the repository on LF (#40).
- `translate:stamp --baseline` reports invalid PT/EN JSON per item instead of aborting; both translation scripts refuse unknown flags; repeated paths are reported as `skipped (duplicate)` (#41).
- `translate:stamp` accepts a new EN post whose `translationStatus` was copied from the PT (or is missing), since it writes `auto` itself (#42).

### Security

- `zod` updated from 4.3.5 to 4.6.7 (GHSA-mrhx-c7xc-m3w5: memory exhaustion when validating
  oversized constrained collections).

## [0.3.0] - 2026-12-20

### Added

- PT → EN translation workflow, run on demand in Claude Code with the `/translate-pt-en` project skill (versioned translation guide: tone, glossary, preservation rules, steps). No API key, and no AI in CI, the build or the deploy.
- `npm run translate:status`: lists every translatable item (posts, UI texts, CV, profile, About) as `missing`, `stale`, `ok` or `orphan` by comparing PT hashes with the EN `sourceHash`; `--json` for the skill, `--ci` for CI.
- `npm run translate:stamp`: validates an EN item (schema, MDX, parity and a preservation check for code, commands, URLs, components and JSON structure) and only then records its `sourceHash`; `--reviewed` marks an up-to-date item as reviewed; `--baseline` wrote the first metadata.
- Translation metadata sidecars (`en.meta.json`) for the JSON content; the existing English texts start as `reviewed`.
- `npm run cv:pdf -- --stale` regenerates only the out-of-date CV PDF.

### Changed

- CI runs `translate:status -- --ci`: a missing translation fails, a stale one shows a warning.
- `content:check` validates the translation metadata of every EN item and warns on stale JSON
  translations too.
- Constitution 2.1.0 (Principle II): a translation marked as reviewed may be retranslated only after the owner confirms that file.

## [0.2.0] - 2026-12-18

### Added

- Bilingual MDX blog: posts in `content/posts/<slug>/{pt,en}.mdx` with the same slug in both
  languages, long-form typography, code highlighting in both themes, heading anchors and
  optimized images.
- Blog page in archive format (grouped by year and month with counts), with filters by tag (all selected tags), year and month, and newest/oldest order, all kept in the URL; full list without JavaScript.
- Post pages with SEO and Open Graph article metadata, `hreflang` between versions, an
  "automatic translation" notice, previous/next links and a reserved slot for the future audio player.
- Five most recent posts on Home.
- RSS 2.0 feeds with the full post at `/pt/rss.xml` and `/en/rss.xml`, with autodiscovery on
  every page.
- Central tag list (`content/tags.json`) with PT and EN labels.
- Drafts visible with a badge on previews and in development, hidden in production; previews are `noindex`.
- Vercel Web Analytics (cookie-free), only on Vercel builds.
- Content checks for posts: PT/EN pair, schema, matching date/tags/published, known tags,
  `sourceHash`, image alt text and files, MDX syntax, and a release gate requiring a published post.
- First post: "Hello World!".

### Changed

- Node.js 26 LTS in CI, production and local development.
- Blog "coming soon" page replaced by the archive.
- MDX is rendered with `@mdx-js/mdx` (the planned `next-mdx-remote` is archived).

## [0.1.0] - 2026-12-17

### Added

- Bilingual site foundation (Portuguese as source, English): every page under `/pt` and `/en`, with `/` redirecting in the browser to the saved language or `/pt`.
- Language selector that keeps the equivalent page and remembers the visitor's choice.
- Light and dark themes: follow the operating system on the first visit, toggle and persist, with no flash while loading.
- Home with a short introduction and contact links; Blog "coming soon" page.
- About and CV page built from structured, validated content, with a print layout and downloadable PDFs (PT and EN) generated from the same data.
- Canonical URLs and `hreflang` alternates (`x-default` → Portuguese) for `italohmb.dev`.
- Content validation at build time: schemas, PT/EN parity, no phone numbers or private emails.
- CI on every PR and push to `main`: lint, type checking, unit tests, content and PDF freshness checks, static build check, browser smoke and accessibility tests, and Lighthouse ≥ 95.

[Unreleased]: https://github.com/italohmb/island/compare/v0.3.1...HEAD
[0.3.1]: https://github.com/italohmb/island/compare/v0.3.0...v0.3.1
[0.3.0]: https://github.com/italohmb/island/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/italohmb/island/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/italohmb/island/releases/tag/v0.1.0
