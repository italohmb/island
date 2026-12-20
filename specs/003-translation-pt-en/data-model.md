# Data Model: PT → EN Translation Workflow

There is no database. Every entity here is a versioned file or a value computed from files.

## Translatable item (`TranslatableItem`)

A PT source paired with its EN counterpart. Items are listed by `src/lib/translation/items.ts` (research R4).

| Field | Type | Rule |
|---|---|---|
| `id` | string | The PT path relative to the repo root, e.g. `content/posts/hello-world/pt.mdx`, `messages/pt.json` |
| `kind` | `"post"` \| `"json"` | A post is a folder under the posts directory. JSON items are the `perLocale` entries of `CONTENT_FILES` |
| `ptPath` | string | Must exist, or the item is `orphan` |
| `enPath` | string | `…/en.mdx` or `…/en.json`. If it does not exist, the item is `missing` |
| `metaPath` | string \| null | The JSON sidecar `…/en.meta.json`. `null` for posts, whose metadata lives in the frontmatter |
| `state` | `missing` \| `stale` \| `ok` \| `orphan` | See the state rules below |
| `status` | `auto` \| `reviewed` \| null | Read from the EN metadata. `null` if there is no EN or no metadata |
| `reason` | string \| null | Why the item is `stale`: `"PT changed"` or `"no metadata"` |

Only `content/posts/*`, `messages/*`, `content/cv/*`, `content/profile/*` and `content/about/*` produce items.
`content/profile.json` and `content/tags.json` are never items.

### State rules

| Condition | State |
|---|---|
| PT exists, EN does not | `missing` |
| EN exists, PT does not | `orphan` |
| EN metadata is absent or invalid | `stale` (reason `no metadata`; `content:check` reports an error) |
| `sourceHash` ≠ hash(PT) | `stale` (reason `PT changed`) |
| `sourceHash` = hash(PT) | `ok` (whatever the status) |

A `reviewed` item is never pending while it is `ok` (spec FR-001, US1 scenario 5).

## Source hash

| Kind | Definition |
|---|---|
| post | The Spec 002 definition, unchanged: `sha256(title + "\n\n" + summary + "\n\n" + body)` of the PT version, with line endings normalized to LF and trailing whitespace trimmed |
| json | `sha256(canonical(PT))`. `canonical` is `JSON.stringify` with object keys sorted recursively, no whitespace, and strings LF-normalized (research R2) |

The value is 64 lowercase hex characters. It is written only by `translate:stamp` (FR-007).

## Translation metadata

### Post: EN frontmatter (`PostTranslationFields`, Spec 002, unchanged shape)

```yaml
translationStatus: auto | reviewed
sourceHash: "<64 hex>"
```

### JSON: sidecar `…/en.meta.json` (`TranslationMeta`, new)

```json
{
  "sourceHash": "<64 hex>",
  "translationStatus": "auto"
}
```

| Field | Rule |
|---|---|
| `sourceHash` | Required, `^[a-f0-9]{64}$` |
| `translationStatus` | Required, `"auto"` or `"reviewed"` |
| other keys | Not allowed (strict schema `TranslationMetaSchema` in `src/lib/content/schemas.ts`) |

Sidecar files: `messages/en.meta.json`, `content/cv/en.meta.json`, `content/profile/en.meta.json`,
`content/about/en.meta.json`. A sidecar without its EN file is an error in `content:check`.

## Status lifecycle

```text
(no EN) ──/translate-pt-en + stamp──▶ auto/ok
auto/ok ──owner: translate:stamp --reviewed (or edits by hand)──▶ reviewed/ok
auto/ok ──PT changes──▶ auto/stale ──/translate-pt-en + stamp──▶ auto/ok
reviewed/ok ──PT changes──▶ reviewed/stale
reviewed/stale ──owner confirms the file──▶ retranslated ──stamp──▶ auto/ok
reviewed/stale ──owner declines or gives no answer──▶ reviewed/stale (file unchanged)
(baseline, once) existing EN JSON without metadata ──translate:stamp --baseline──▶ reviewed/ok
```

`translate:stamp --reviewed` refuses `stale` items, so `reviewed` always means "approved against the current PT".

## Preservation profile (research R7)

What must be identical between PT and EN before an item can be stamped:

| Kind | Compared |
|---|---|
| post | The frontmatter fields `date`, `tags`, `published`, `audioUrl`. Fenced code (language + content) and inline code, in order. Link and image URLs. MDX/JSX element names and attribute values, except text attributes (`alt`, `title`, `label`, `caption`) |
| json | Key paths, nesting, key order and array lengths. Non-string values. Strings that are URLs, email addresses or ISO dates |

## CV PDF record (Spec 001, behavior extended)

`public/cv-pdf.hash.json` keeps one input hash per locale. `cv:pdf -- --stale` regenerates only the locales whose hash
differs and rewrites the file (research R9). The sidecars are not CV inputs.
