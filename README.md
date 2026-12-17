# Fora do Quadro

An independent, long-running fictional universe about the entertainment industry and the creative recovery of a fictionalized Cartoon Network. The story begins in 2027. All human characters are fictional; real companies and brands appear only as fictionalized elements, and fictional decisions are never real-world information.

This repository is the **canon database and tooling**: structured JSON records, schemas, validation, a Google Docs episode importer, and the groundwork for a wiki-style website. Narrative is written elsewhere (Google Docs); this repo extracts, validates and organizes it.

## Quick start

```powershell
npm install
npm run validate:quiet
```

Requires Node 22+. No database or external services are needed except Google Docs for live episode import.

| Command | What it does |
| --- | --- |
| `npm run canon:validate` | Schema, ids, references, episodes, chronology, weekdays, universe boundaries, sources, canon status, assets, production stages, index freshness |
| `npm run canon:prepare` | Validates, then regenerates `index/` (derived, not canon) |
| `npm run episodes:import` | Imports/syncs episodes from the Official Episodes Google Doc |
| `npm run typecheck` / `npm test` | TypeScript check / unit tests |
| `npm run validate` / `validate:quiet` | Everything above (full / summary output) |

## Layout

See `CLAUDE.md` for the repository map and `docs/` for rules and workflows. Start with `docs/canon/CANON_RULES.md`.

## Design decisions

- **Plain JSON files + JSON Schema (Ajv)**: one file per entity, diffable, no database. Dependencies: `ajv`, `ajv-formats`, `google-auth-library` (service-account auth for Docs), dev: `typescript`, `tsx`, `vitest`.
- **Registry-driven validation** (`scripts/lib/kinds.ts`): adding an entity kind = schema + registry entry.
- **Two universes**: outer (industry) and inner (one namespace per animated series, ids `<series>-<slug>`).
- **Generated indexes** in `index/` are deterministic and checked for staleness.
- **Importer** reads Google Docs through the REST API server-side; fixtures are synthetic and kept out of `data/`.

## Privacy

The repository is public. Credentials, private reference photos and anything identifying real people must stay outside it. See `.gitignore` and `docs/canon/PENDING_CANON.md`.
