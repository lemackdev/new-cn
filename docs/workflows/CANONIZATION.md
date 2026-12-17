# Canonization Workflow

Run for every canonization request. Read only what each step needs (use `index/*.json` to locate records).

1. Identify the latest imported episode: `index/episodes.json`; check `canonization.status` (`not-started` / `needs-review`).
2. Read the finalized episode (`data/episodes/content/episode-NNN.md` + record header).
3. Inspect relevant existing entities (Grep ids/names in `data/`; read only matches).
4. Extract only **explicitly established** facts. Tag each claim: objective event, opinion, rumor, journalism, or corporate decision.
5. Identify changes to existing facts.
6. Detect contradictions. Do not resolve by improvisation: create a retcon record (`proposed`) and ask the user/ChatGPT.
7. Create/update individual JSON records (one file per entity; never a central file). Unknown fields stay null/`"TBD"`. Append history instead of overwriting. New entities: `canonStatus: APPROVED`, `sources: [{ref: "episode-NNN", locator}]`, `firstAppearance`.
8. Update `data/timeline/` events and the episode's `timelineEventIds`, `characterIds`, `locationIds`, `organizationIds`, `animatedSeriesIds`.
9. Update `docs/world-state/CURRENT_WORLD_STATE.md` and `docs/timeline/MASTER_TIMELINE.md`.
10. Update provenance (sources on every new/changed record).
11. Set episode `canonization` to `{status: "complete", lastCanonizedHash: <source.contentHash>}`. Run `npm run canon:prepare`.
12. Run `npm run validate:quiet`; fix failures.
13. Report: records created/changed, timeline/world-state edits, contradictions and unresolved TBDs.
14. Commit only when authorized.

Never canonize from rejected or hypothetical alternatives, never generate content to fill missing fields. Animated entities: id `<series-id>-<slug>`, `animatedSeriesId` set, same-series references only.
