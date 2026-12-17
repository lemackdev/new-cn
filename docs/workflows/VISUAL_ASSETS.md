# Visual Assets Workflow

1. Put the file under `assets/` (outer: `characters|organizations|locations|branding|promotional`; animated: `assets/animated-series/<series-id>/{branding,characters,model-sheets,expressions,turnarounds,poses,backgrounds,props,storyboards,title-cards,promotional,concept-art}`). Animated assets must live under their own series folder.
2. Create `data/visual-assets/<id>.json`: `entityRefs`, `animatedSeriesId`, `assetType`, `path`, `sha256` (recommended; validator detects silent overwrites), `approvalStatus` (`approved|draft|experimental|rejected|retired`), `version`, `createdAt`, `sources`, `continuityNotes`.
3. Generated ≠ official. Only `approved` assets are canonical designs; link them from entities (`approvedModelSheetIds`, `visualAssetIds`, `logoAssetIds`).
4. Changing an approved design: add a new asset with `version` + 1 and `supersedes: <old id>`; mark the old one `retired` (move the file to `archive/retired-assets/` and update its `path`).
5. Never commit private reference photos or anything identifying a real person. Keep them outside the repo.
6. Run `npm run validate:quiet`.
