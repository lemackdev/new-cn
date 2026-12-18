# Visual Assets Workflow

Check `hairReferenceId` first for hairstyle decisions. In `agatha-obviously-amanda-scale-v2`, Agatha wears loose black curls with curled bangs and Amanda wears Agatha's original long angular black hair. These hairstyles override older drawings. Other elements of the height study remain under review.

For **Agatha, Obviously!**, check each character's `approvedModelSheetIds` before drawing. Preserve the original face, silhouette, color, proportions and established personality. Ask for explicit authorization before any redesign. When details are missing, keep proposed views and acting choices separate from character facts.

Save each new generated material as `PROPOSED` with `approvalStatus: draft` and `archive.status: Under Review`. Promotion requires manual approval with a source. Record the tool credit separately from any fictional artist. Never infer an episode, production date or studio decision from a study. See `agatha-obviously-visual-direction` and the [archive workflow](../../website/README.md).

1. Put the file under `assets/` (outer: `characters|organizations|locations|branding|promotional`; animated: `assets/animated-series/<series-id>/{branding,characters,model-sheets,expressions,turnarounds,poses,backgrounds,props,storyboards,title-cards,promotional,concept-art}`). Animated assets must live under their own series folder.
2. Create `data/visual-assets/<id>.json`: `entityRefs`, `animatedSeriesId`, `assetType`, `path`, `sha256` (recommended; validator detects silent overwrites), `approvalStatus` (`approved|draft|experimental|rejected|retired`), `version`, `createdAt`, `sources`, `continuityNotes`.
3. Generated ≠ official. Only `approved` assets are canonical designs; link them from entities (`approvedModelSheetIds`, `visualAssetIds`, `logoAssetIds`).
4. Changing an approved design: add a new asset with `version` + 1 and `supersedes: <old id>`; mark the old one `retired` (move the file to `archive/retired-assets/` and update its `path`).
5. Never commit private reference photos or anything identifying a real person. Keep them outside the repo.
6. Run `npm run validate:quiet`.
