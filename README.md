# island

Personal site of Ítalo Batista at [italohmb.dev](https://italohmb.dev): Home, Blog and About/CV,
in Portuguese (source language) and English, with RSS feeds. Static pages on Vercel Hobby,
zero running cost.

Rules of the project live in [`.specify/memory/constitution.md`](.specify/memory/constitution.md);
each feature has its spec, plan and tasks under [`specs/`](specs/).

## Requirements

- Node.js 26 LTS (`nvm use`) and npm
- Chromium for Playwright, only for tests and PDF generation: `npx playwright install chromium`

## Commands

| Command                       | What it does                                                                                                                          |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`                 | Development server at http://localhost:3000                                                                                           |
| `npm run build` / `npm start` | Production build (validates content first) / serve it                                                                                 |
| `npm run lint`                | ESLint + Prettier check (`npm run format` fixes formatting)                                                                           |
| `npm run typecheck`           | TypeScript, no emit                                                                                                                   |
| `npm test`                    | Unit tests (Vitest)                                                                                                                   |
| `npm run test:e2e`            | Browser smoke and accessibility tests (Playwright)                                                                                    |
| `npm run lighthouse`          | Lighthouse CI, every category ≥ 95 (needs a build)                                                                                    |
| `npm run content:check`       | Schemas, PT/EN parity, posts and tags, no phone/private email; `-- --release` also rejects placeholders and requires a published post |
| `npm run cv:pdf`              | Regenerate `public/cv-pt.pdf`, `public/cv-en.pdf` and their hash (local only); `-- --stale` prints only the out-of-date ones          |
| `npm run cv:check`            | Fail if a CV PDF is missing or out of date                                                                                            |
| `npm run check:static`        | Fail if a public page is not prerendered or middleware exists (needs a build)                                                         |
| `npm run translate:status`    | List every translatable item as `missing`, `stale`, `ok` or `orphan` (no AI); `-- --ci` fails on missing, warns on stale              |
| `npm run translate:stamp`     | Validate an EN item and record its `sourceHash` (`auto`); `-- --reviewed <path>` marks it reviewed                                    |
| `npm run translate:stamp`     | `-- --confirm-reviewed <path>` stamps a stale `reviewed` item (only after you confirm that file); unknown flags are refused           |

## Writing a post

1. Create `content/posts/<slug>/pt.mdx` (lowercase kebab-case slug) with this frontmatter:

   ```yaml
   ---
   title: "Título"
   date: 2026-12-18
   summary: "Resumo de uma linha (até 200 caracteres)."
   tags: [pessoal]
   published: false
   translationStatus: source
   ---
   ```

2. Run `/translate-pt-en` in Claude Code to create `content/posts/<slug>/en.mdx` (see
   [Translating to English](#translating-to-english)). To write it by hand instead, use the same
   `date`, `tags` and `published`, `translationStatus: auto`, and run
   `npm run translate:stamp -- content/posts/<slug>/en.mdx` to record the `sourceHash`.
3. Tags must exist in `content/tags.json` with a PT and an EN label.
4. Images go in `public/blog/<slug>/` and are written as `![alt text](/blog/<slug>/file.webp)`;
   alt text is required.
5. Drafts (`published: false`) appear with a badge in `npm run dev` and on PR previews, never in
   production. Set `published: true` in both files to publish.

Tests use the fixture posts in `tests/fixtures/posts` (`ISLAND_POSTS_DIR`), never the real ones.

## Editing content

All other content is versioned JSON, validated at build time. Write in Portuguese first, then
produce the English counterpart (every PT file needs an EN file with the same structure; see
[Translating to English](#translating-to-english)):

- UI text: `messages/pt.json`, `messages/en.json` (same keys)
- Profile: `content/profile.json` (name, links) and `content/profile/{pt,en}.json`
- About me: `content/about/{pt,en}.json`
- CV: `content/cv/{pt,en}.json`

After changing the CV, the profile, or anything under `src/components/cv/` or `src/styles/`,
run `npm run cv:pdf` and commit the regenerated PDFs and `public/cv-pdf.hash.json`; CI fails
otherwise.

## Translating to English

Portuguese is the source; English is produced on demand, on the feature branch, before the PR.
Nothing in CI, the build or the deploy calls an AI.

1. Edit the PT files (posts, `messages/pt.json`, `content/{cv,profile,about}/pt.json`).
2. `npm run translate:status` lists what is pending: `missing`, `stale` (PT changed) or `ok`.
3. In Claude Code, run `/translate-pt-en` (skill in `.agents/skills/translate-pt-en/`). It
   translates only the pending items, writes them as `auto` and stamps them. For a file you
   already marked `reviewed`, it shows what changed in the PT and asks before retranslating it;
   the stamp refuses a stale `reviewed` file unless it gets `--confirm-reviewed` for it.
4. Review the EN diff. Approve a file with
   `npm run translate:stamp -- --reviewed <en file>`, or leave it `auto` (posts then show the
   "automatic translation" notice).
5. Commit, open the PR. CI runs `translate:status -- --ci`: it fails on a missing EN and warns on
   a stale one.

Translation metadata lives in the EN post frontmatter and, for JSON, in a sidecar next to each EN
file (`en.meta.json`). Only `translate:stamp` writes the `sourceHash`. You can always edit EN by
hand; run `translate:stamp` afterwards if the PT also changed.

## Workflow

Feature branch → PR (CI + Vercel preview) → merge to `main` (production). Update `VERSION` and
`CHANGELOG.md` on every release and tag it `vX.Y.Z`.
