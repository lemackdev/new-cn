# TODO

## Blocked
- Live Google Docs sync not verified: needs service-account credentials and the doc shared (view) with that account. Run `npm run episodes:import -- --dry-run` once configured.
- Universe Bible and Animated Episodes documents do not exist yet; IDs unset in `.env.example`; importers for them are not implemented.

## Deferred (build when first needed)
- Extend the archive website with episode and studio pages when records exist.
- Scene-level extraction (timestamp subtitles → scene list) for chronology checks.
- Entity scaffolding commands (`entity:new-*`).
- Extra checks: series `productionStatus` vs production-project, asset duplication by image hash, wikilink/link validation.
- Schemas for credit, contract, release, publication, audience-metric, award are minimal; extend when real data arrives.

## Waiting on ChatGPT / user
- Episode 001 and the main human protagonist.
