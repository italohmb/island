# Quickstart: validating the PT → EN translation workflow

Commands and outputs are defined in [contracts/scripts.md](contracts/scripts.md) and
[contracts/translate-skill.md](contracts/translate-skill.md). Run everything on a feature branch, never on `main`.

## Prerequisites

- Node 26 (`nvm use`), `npm ci`.
- Claude Code for scenarios 4–7. Scenarios 1–3 and 8 need no AI.

## 1. Baseline (once, in this feature)

```bash
npm run translate:stamp -- --baseline
npm run translate:status
```

Expected:

- Four sidecars are created (`messages`, `cv`, `profile`, `about`), all `reviewed`.
- Status lists every item as `ok`.
- `npm run content:check` passes.

## 2. Detection (US1)

1. Edit one sentence of `content/posts/hello-world/pt.mdx`. Status shows only that post as `stale`
   (`reviewed`, PT changed).
2. Change only `tags` or `published` in the same PT file. The post stays `ok`.
3. Revert the edits. Everything is `ok` again.
4. Change a value in `messages/pt.json`. `messages/pt.json` is `stale`.
5. Run `npm run translate:status -- --json`. The items match the table output.

## 3. Stamp guards (no AI)

1. Make a deliberate bad EN edit, e.g. change a URL inside `content/posts/hello-world/en.mdx`. Run
   `npm run translate:stamp -- content/posts/hello-world/en.mdx`: it is refused with a preservation error, and nothing
   is written.
2. Run `npm run translate:stamp -- --reviewed content/cv/en.json` while the CV is `stale`: refused.
3. The unit tests cover the same cases with fixtures: `npm test`.

## 4. New post (US2)

1. Create `content/posts/teste-traducao/pt.mdx`, a draft with a fenced code block, an inline command, a link and an
   MDX component.
2. Run `/translate-pt-en` in Claude Code.
3. Expected:
   - `en.mdx` is created with `translationStatus: auto` and a stamped `sourceHash`.
   - The code, the link target and the component are identical to the PT.
   - `translate:status` shows `ok`, and `content:check` passes.
4. Delete the test post afterwards.

## 5. Reviewed protection (US3)

1. With `content/cv/pt.json` edited (one bullet), run `/translate-pt-en` and answer **no** for the CV. `en.json` and
   `en.meta.json` are unchanged (`git diff --exit-code content/cv/en*`), and status still shows `stale`.
2. Run it again and answer **yes**. Only the changed bullet differs in `en.json`, the sidecar becomes `auto`, and
   the status is `ok`.

## 6. CV PDF (US5)

After step 5.2, `public/cv-en.pdf` and `public/cv-pdf.hash.json` changed, `public/cv-pt.pdf` did not, and
`npm run cv:check` passes.

## 7. Nothing pending

When everything is `ok`, `/translate-pt-en` reports that nothing is pending and `git status` stays clean.

## 8. CI (US4)

```bash
npm run translate:status -- --ci; echo $?
```

- With a `stale` item: a `::warning` line names it and the exit code is 0.
- With an EN file removed: a `::error` line names it and the exit code is 1.
- On the PR, the `quality` job shows the warning annotation and passes.

## 9. Regression gates

`npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, `npm run check:static`, `npm run test:e2e` and
`npm run cv:check` all pass. `grep -ri anthropic .github scripts src` finds no API usage.
