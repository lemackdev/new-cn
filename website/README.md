# Production Archive

The site is a read-only view of repository records. The repository stores materials and revision history. The browser has no upload or editing credentials.

## Preview and deployment

- From the repository root, use Node 22 or later, `npm ci`, then `npm run dev`. This builds once and starts a loopback-only preview without a password. Rebuild after changes.
- Deploy from the repository root using the Vercel CLI without Git integration to keep deployment addresses out of GitHub. Set a long random `ARCHIVE_PASSWORD` in the hosting environment for each deployment environment. The username is `archive`. A missing password closes access.
- The root middleware protects the site, catalog and media on Vercel. Do not serve `website/out` separately on a public host. After deployment check an anonymous request to both the homepage and a media file before relying on the gate.
- Repository access is separate. Only commit original materials cleared for repository distribution. Keep private references, credentials and identifying information outside the repository.

## Add materials

1. Follow [the asset workflow](../docs/workflows/VISUAL_ASSETS.md). Use a new filename, ID and SHA-256 per revision. Copy the structure of [the Chico record](../data/visual-assets/agatha-obviously-chico-v1.json). Use `assetType: other` for formats without a more specific asset type.
2. Set `animatedSeriesId` and add character or animated episode IDs to `entityRefs`. Use the fictional production date in `createdAt`, or null if unknown. Set unknown creators to null. Never substitute a file or upload timestamp. Approved outer objective events associated with the series appear alongside dated work. Undated work stays separate.
3. Fill in `archive` using [the schema](../schemas/visual-asset.schema.json). The category keys are `development`, `designs`, `models`, `backgrounds`, `boards`, `voices` and `unused`. Use tags for finer distinctions. Optional fields cover dialogue, panel number, timing, creative decisions, voice description and language (including `pt-BR`).
4. Use image (PNG, JPEG, WebP, AVIF), document (PDF, TXT), audio (MP3, OGG, WAV, M4A) or video (MP4, WebM). Browser playback depends on the codec. Set `publicDisplayApproved` to true only for cleared materials. This flag controls inclusion independently of design approval.
5. Set `supersedes` to the prior record ID and increment `version` for each revision. Keep previous files and records. Retire superseded approved designs per the asset workflow. Check both versions in the viewer.
6. Run `npm run validate`, then `npm run build`. The build validates hashes, links and indexes before projecting display fields and copying cleared files.

| Archive status | approvalStatus |
| --- | --- |
| Exploration | experimental |
| Work in Progress or Under Review | draft |
| Approved | approved (also requires APPROVED canon) |
| Rejected | rejected |
| Archived | retired |

New approved series appear automatically. Use `characterGroup` for registry sections and `pilotCast` for pilot participants. Only confirmed series, characters and episodes are used for navigation. The interface styling does not establish a series' official visual identity.
