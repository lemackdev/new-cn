# Episode Import Workflow

Source: Official Episodes Google Doc (`GOOGLE_DOCS_EPISODES_DOCUMENT_ID`). Importing ≠ canonizing.

## Setup (once)
1. Create a Google service account; enable the Google Docs API; share the document with the account's e-mail as **Viewer** (the tool never changes sharing).
2. Copy `.env.example` to `.env`; set `GOOGLE_SERVICE_ACCOUNT_JSON` or `GOOGLE_APPLICATION_CREDENTIALS` (key file outside the repo).

## Run
`npm run episodes:import -- --dry-run` (report only) → `npm run episodes:import` → `npm run canon:prepare` → `npm run validate:quiet`.
Offline: `npm run episodes:import -- --fixture tests/fixtures/synthetic/episodes-document.synthetic.json --dry-run` (fixtures cannot be written into the real `data/`).

## Document format
Heading 1 `Episódio NNN: Título` → date/time paragraph (`15 de março de 2027, segunda-feira, 9h30`) → location paragraph → narrative paragraphs. Timestamp subtitles in the narrative are plain text. Emphasis becomes Markdown (`*it*`, `**bold**`).

## Behavior
- Episodes identified by number → id `episode-NNN`. Per-episode content hash (title + date line + location + body).
- Actions: `created`, `unchanged` (no write), `rewritten` (same id; old hash appended to `revisions`; canonization → `needs-review`), `repaired` (content file restored), `skipped` (invalid/duplicate/other-document; existing files untouched).
- Reports: duplicates, missing numbers, out-of-order headings, unrecognized Heading 1, bad dates/weekdays, records absent from the document (never deleted).
- Fetch/auth failures write nothing. Files are written atomically. Output: text report (`--json`, `--report <file>` available).
- Not canonized: entity reference arrays stay empty until `docs/workflows/CANONIZATION.md`.

## Status
Parser and import logic are tested on synthetic fixtures. Live Google API sync is **not verified** until credentials exist.
