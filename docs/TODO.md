# TODO

## Blocked
- Live Google Docs sync not verified: needs service-account credentials and the doc shared (view) with that account. Run `npm run episodes:import -- --dry-run` once configured.
- Universe Bible and Animated Episodes documents do not exist yet; IDs unset in `.env.example`; importers for them are not implemented.

## Deferred (build when first needed)
- Website scaffold (`website/`), per-series pages.
- Scene-level extraction (timestamp subtitles → scene list) for chronology checks.
- Entity scaffolding commands (`entity:new-*`).
- Extra checks: series `productionStatus` vs production-project, asset duplication by image hash, wikilink/link validation.
- Schemas for credit, contract, release, publication, audience-metric, award are minimal; extend when real data arrives.
- Move `docs/canon/PENDING_CANON.md` items into `data/` once the first animated series has an identity.

## Waiting on ChatGPT / user
- Episode 001 and the main human protagonist.
- First series title and identity.
