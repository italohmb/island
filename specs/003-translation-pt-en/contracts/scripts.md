# Contract: translation scripts and CI

This contract extends [Spec 002 scripts](../../002-blog-mdx/contracts/scripts.md). None of these scripts uses the
network or an AI service.

## New npm scripts

| Script | Command |
|---|---|
| `translate:status` | `node scripts/translate-status.ts` |
| `translate:stamp` | `node scripts/translate-stamp.ts` |

Both honor `ISLAND_POSTS_DIR`, like the content check.

### `translate:status [--ci] [--json]`

Default output: one line per item, sorted by path, then a summary line.

```text
STATE    STATUS    KIND  PATH
missing  -         post  content/posts/novo-post/pt.mdx
stale    reviewed  json  content/cv/pt.json          (PT changed)
ok       auto      post  content/posts/hello-world/pt.mdx
…
3 items: 1 missing, 1 stale, 1 ok, 0 orphan
```

- Any other argument is refused with the usage line (exit 1).
- `--json` prints `{ "items": TranslatableItem[], "counts": {…}, "errors": [] }`, each item with `storedHash` added (the skill uses it to find the last stamp). The fields are listed in
  [data-model.md](../data-model.md).
- Exit codes:

| Mode | Exit 0 | Exit 1 |
|---|---|---|
| default | always, unless a file cannot be read | a file cannot be read or parsed |
| `--ci` | no `missing` and no `orphan` items. Each `stale` item prints `::warning file=<enPath>::translation is stale (<reason>)` | at least one `missing` or `orphan` item; each one prints `::error file=<path>::…` |

### `translate:stamp <path...> [--reviewed | --confirm-reviewed] | --baseline`

Each `path` is a PT or EN file of an item (either one identifies the item).

| Mode | Effect | Refuses (exit 1, nothing written for that item) |
|---|---|---|
| default | Validates the EN item as it will be written (`translationStatus: auto` and the new `sourceHash`; schema, MDX compile, existing parity checks, preservation profile), then writes `sourceHash` = hash(PT) and `translationStatus: auto` | Validation fails. EN file missing. The item is `reviewed` and up to date. The item is `stale` + `reviewed` (FR-011) |
| `--confirm-reviewed` | Default mode, but a `stale` + `reviewed` item is stamped too. Pass it only for files the owner confirmed | Same as default, except `stale` + `reviewed` |
| `--reviewed` | Sets `translationStatus: reviewed`. The hash is not changed | The item is not `ok` |
| `--baseline` (no paths, no other flag) | For every JSON item without a sidecar: writes the sidecar with the current PT hash and `reviewed` | The PT or EN JSON cannot be read or parsed (refused with the error; other items continue). A sidecar already exists for that item (it is skipped and reported) |

- Post frontmatter is edited line by line. Only `sourceHash:` and `translationStatus:` change; every other byte is
  kept. Edited and added lines reuse the file's line ending (`\r\n` or `\n`).
- Sidecars use 2-space JSON with a final newline.
- Output: one line per item, `stamped`, `refused: <reason>` or `skipped`. A second path for an item already listed is
  reported as `skipped (duplicate)`.
- Unknown flags, `--baseline` with paths or another flag, and `--reviewed` with `--confirm-reviewed` are refused with
  the usage line (exit 1) before anything is written.
- Exit code: 0 if no item was refused.

## Changed scripts

| Script | Change |
|---|---|
| `content:check` | Validates the sidecars (`TranslationMetaSchema`). A sidecar without its EN file is an error. Absent or invalid metadata on any EN item is an error. Warns on `stale` items of every kind, not only posts. Uses `src/lib/translation/` |
| `cv:pdf -- --stale` | New flag: prints only the locales whose input hash is out of date, then rewrites `public/cv-pdf.hash.json`. Without the flag, the script works as before |

## CI (`.github/workflows/ci.yml`)

| Job | Change |
|---|---|
| `quality` | Adds `npm run translate:status -- --ci` after `content:check` |

CI never translates and never needs an AI credential (spec FR-017, FR-019).
