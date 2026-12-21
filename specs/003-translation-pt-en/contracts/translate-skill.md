# Contract: `/translate-pt-en` skill

File: `.agents/skills/translate-pt-en/SKILL.md`, exposed as `.claude/skills/translate-pt-en` through the existing
symlink. It runs only in Claude Code, started by the owner (spec FR-009, FR-016).

## Frontmatter

- `name: translate-pt-en`
- `description`: says when to use the skill: translate pending PT content to EN after editing PT, on a feature branch.

## Sections the skill must contain

1. **Scope and guardrails**:
   - Never run on `main`.
   - Never change PT files.
   - Never type or edit `sourceHash`.
   - Never change a `reviewed` file without the owner's confirmation for that file.
   - Never touch `content/tags.json` or `content/profile.json`.
2. **Procedure**: the steps in research R8, in order, with the exact commands:
   - `npm run translate:status -- --json`
   - `npm run translate:stamp -- <paths>`
   - `npm run translate:stamp -- --confirm-reviewed <paths>`, only for `stale` + `reviewed` files the owner confirmed
   - `npm run cv:check` (and `npm run cv:pdf -- --stale` if it fails)
   - `npm run content:check`
   - `npm run translate:status`
3. **Confirmation for reviewed files**: for each `stale` + `reviewed` item:
   - show the PT diff since the last stamp;
   - ask one yes/no question for that file;
   - skip the file when the answer is no or there is no answer.
4. **Translation rules**: tone (natural, technical, professional, faithful to the PT, no added content) and the list of
   what to translate: title, summary, body, and the text values in JSON.
5. **Preservation rules**: the items in FR-013 and the preservation profile in [data-model.md](../data-model.md). The
   stamp script rejects a translation that breaks them.
6. **JSON rules**:
   - Keep the keys, their order and the structure.
   - In a `stale` file, change only the entries whose PT value changed since the last stamp, add new keys and delete
     removed keys.
   - Keep the ICU placeholders (`{name}`) exactly as they are.
7. **Glossary**: research R11.
8. **Final report**: the items written, skipped (declined) and refused (validation), and whether the CV PDF was
   regenerated. It ends with the next step: review the EN diff, then optionally run
   `npm run translate:stamp -- --reviewed <paths>`.

## Observable outcomes

| Situation | Result |
|---|---|
| Nothing pending | Reports "nothing to translate" and changes no file (US2 scenario 5) |
| `missing` / `stale` + `auto` | EN written with `auto` and stamped. The status command shows `ok` |
| `stale` + `reviewed`, confirmed | EN retranslated as `auto` and stamped |
| `stale` + `reviewed`, declined or no answer | File identical byte for byte, still `stale` |
| Translation fails validation twice | Item not stamped and still pending, error reported (FR-014) |
| EN CV PDF out of date after the run | `cv:pdf -- --stale` regenerated it. `cv:check` passes |
