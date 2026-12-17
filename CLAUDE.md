# Fora do Quadro

Independent long-running fictional universe about the entertainment industry and the creative recovery of a fictionalized Cartoon Network (starts 2027). Canon repo + future wiki site. Architecture is modeled on `kairos-universe` (architecture only; no Kairos content).

## Responsibilities
- ChatGPT: narrative, characters, animated series/episodes, creative direction, visual generation, publishing episodes to Google Docs, Universe Bible.
- Claude (this repo): architecture, canon extraction, JSON records, continuity validation, timeline, asset organization, import tooling, docs, website.
- Never invent narrative events, characters, series, titles, numbers or financial results to fill fields. Unknown = `null` / `"TBD"` / absent.

## Map
- `data/<kind>/*.json` canonical records (source of truth), one file per entity, file name = `id`. `data/episodes/content/*.md` imported episode text.
- `schemas/` JSON Schemas (`common.schema.json` shared). `scripts/lib/kinds.ts` = kind registry + reference rules.
- `index/` generated navigation only (never edit, never canon). `assets/` public visuals. `archive/` sources/retired assets.
- `docs/`: `canon/` (rules, `PENDING_CANON.md`), `creative/`, `timeline/MASTER_TIMELINE.md`, `world-state/CURRENT_WORLD_STATE.md`, `retcons/`, `workflows/`, `TODO.md`.
- `tests/fixtures/synthetic/` fake Google Docs data. NEVER canon, never copy into `data/`.

## Canon rules (details: `docs/canon/CANON_RULES.md`)
- Statuses: APPROVED, PROPOSED, TBD, REJECTED, RETCONNED. Facts in finalized main episodes are canon unless explicitly superseded.
- Proposals, concept art, generated images are not canon. Contradictions are recorded (retcon record + `docs/retcons/`), never resolved by improvisation or silent overwrite.
- Two layers: outer (industry, human characters, main episodes) vs inner (each animated series). Animated records carry `animatedSeriesId`; id = `<series-id>-<slug>`. Never mix an animated character with a human one.
- Keep separate: production dates, broadcast dates, in-show dates. Keep separate: objective events / opinions / rumors / journalism / corporate decisions (`assertionType`).
- IDs: lowercase kebab-case, stable, never reused. Episodes: `episode-NNN` (3+ digits, unlimited); rewrites keep the id.
- Fictional corporate decisions are never real-world information.

## Source hierarchy
1. Finalized main episodes (Official Episodes Google Doc, imported). 2. Explicit user decisions / Universe Bible (record as `data/sources/` entries). 3. Animated episodes (canon for their own series). 4. Approved visual references. 5. Other verified sources. Pending, not-yet-published decisions live in `docs/canon/PENDING_CANON.md`.

## Commands
- `npm run validate:quiet` full check, short output (log: `.validate.log`). `npm run validate` verbose.
- Fast: `npm run canon:validate`, `npm run typecheck`, `npm test`. After data changes: `npm run canon:prepare` (regenerates `index/`).
- Import: `npm run episodes:import [-- --dry-run]` (needs `.env`, see `.env.example`). Offline test: `-- --fixture tests/fixtures/synthetic/episodes-document.synthetic.json --dry-run`.

## Workflows (read the one you need)
- Canonization: `docs/workflows/CANONIZATION.md`. Import: `docs/workflows/EPISODE_IMPORT.md`. Visuals: `docs/workflows/VISUAL_ASSETS.md`.
- Import ≠ canonize. An imported episode may have empty entity arrays and `canonization.status: not-started`.

## Visual continuity
- Human refs (`assets/characters/`) separate from animated (`assets/animated-series/<series-id>/...`). Only `approvalStatus: approved` is official; never overwrite an approved asset, add a new version with `supersedes`. Private real-world reference photos and anything identifying a real person never enter the repo (public) or the website.

## Security
- Credentials and doc IDs via env only (`.env` is git-ignored). Server-side only. Never change document sharing. Repo is PUBLIC.

## Token efficiency
- Read only the docs/records the task needs: Grep first, then Read with offset/limit. Use `index/*.json` to locate records; do not load the whole universe. Do not re-read files already in context. Pipe long logs to a file.
- One topic per session. Handoff: when context is large or topic changes, write a short note (done, decisions, files touched, next step) and start a new session. Update `docs/TODO.md` for open items.
