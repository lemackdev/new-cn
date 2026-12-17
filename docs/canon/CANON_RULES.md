# Canon Rules

Govern every document, record, asset description and future wiki page.

## 1. Statuses
`APPROVED` established canon · `PROPOSED` suggested, not canon · `TBD` undecided · `REJECTED` explicitly dismissed · `RETCONNED` was canon, superseded (needs a retcon record).

1. Facts established in finalized main episodes are canon unless explicitly superseded.
2. Proposals, unapproved concept art, generated images and speculation are never canon automatically.
3. An APPROVED record needs provenance (`sources`), except episode/animated-episode/source records, which are provenance themselves. An APPROVED record cannot cite a non-APPROVED source (validator: `canon-source-status`).
4. Never invent missing information. Unknown = `null`, absent, or `"TBD"`. Validation accepts these.
5. Never resolve contradictions by improvisation. Record the conflict (retcon record, `docs/retcons/RETCON_HISTORY.md`), keep both versions in their layers.
6. Never silently overwrite an established fact. Change = new state appended (history arrays) or a retcon record.
7. Do not canonize from rejected or hypothetical alternatives.

## 2. Source hierarchy
1. Finalized main episodes (imported from the Official Episodes document).
2. Explicit user decisions and Universe Bible entries (recorded as `data/sources/` records; before a series exists, in `PENDING_CANON.md`).
3. Animated episodes, canon for their own series only.
4. Approved visual references.
5. Other verified sources.
Conflict between levels: record it; do not pick a third version.

## 3. Two narrative layers
- **Outer**: industry, human characters, organizations, studios, contracts, production, reception, main episodes.
- **Inner**: one universe per animated series (characters, locations, seasons, animated episodes, rules, internal timeline).
- Animated records carry `animatedSeriesId`; their id is `<animatedSeriesId>-<slug>` so identical names in different series never collide. Animated records may reference only their own series. Outer records reference animated series, never animated characters. Relationships never mix layers.
- Keep separate: production dates (outer), broadcast dates (outer), in-show dates (inner).

## 4. Kinds of claim (`assertionType`)
`objective-event` · `character-opinion` · `rumor` · `fictional-journalism` · `corporate-decision`. A journalist panning a cartoon does not make it objectively unsuccessful. Audience metrics, publications and contracts must carry the claim type.

## 5. Identifiers
Lowercase kebab-case, stable, never reused, file name = id. Renames keep the id unless canon says it is a different entity. Episodes: `episode-NNN`, at least 3 digits, no upper limit (`episode-1000`). A rewritten episode keeps its id; old hashes are kept in `revisions`.

## 6. History
Employment, residence, relationship and organization states are appended with `from`/`to`; do not overwrite earlier states.

## 7. Production lifecycle
Stages: concept, pitch, development, visual-development, pilot-writing, storyboarding, voice-casting, animatic, animation-testing, pilot-production, pilot-review, greenlit, season-production, post-production, marketing, released, renewed, hiatus, cancelled, completed. Projects may go back to earlier stages or end at any point. Record milestones (date + sources); `currentStage` equals the latest milestone. Series progress independently.

## 8. Fiction vs reality
All human characters are fictional. Real companies/platforms/events may appear fictionalized (`fictionalizedRealWorldEntity`). Never present fictional corporate decisions as real information.

## 9. Privacy
Public repo. No credentials, private reference photos, identifying info about real people, or private source material. Private references stay outside the repo; only a neutral statement that a reference exists may be recorded.
