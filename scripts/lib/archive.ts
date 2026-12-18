import path from 'node:path';
import type { CanonRecord } from './repo.js';

const extensions: Record<string, string[]> = {
  image: ['.png', '.jpg', '.jpeg', '.webp', '.avif'],
  document: ['.pdf', '.txt'],
  audio: ['.mp3', '.ogg', '.wav', '.m4a'],
  video: ['.webm', '.mp4'],
};

// Only project fields intended for display. Never serialize the entire canon database.
export function catalog(records: CanonRecord[]) {
  const approved = (kind: string) =>
    records.filter((r) => r.kind === kind && r.data.canonStatus === 'APPROVED').map((r) => r.data);
  const media = new Map<string, string>();
  const productions = approved('animated-series').map((series) => {
    const belongs = (d: CanonRecord['data']) => d.animatedSeriesId === series.id;
    const characters = approved('animated-character')
      .filter(belongs)
      .map((c) => ({
        id: c.id,
        name: c.fullName,
        group: c.characterGroup,
        pilot: c.pilotCast,
        references: c.approvedModelSheetIds ?? [],
        hairReference: c.hairReferenceId,
        bio: [c.narrativeRole, c.species, c.physicalAppearance, c.personality].filter(Boolean).join(' · '),
      }));
    const seasons = approved('season').filter(belongs);
    const episodes = approved('animated-episode')
      .filter(belongs)
      .map((e) => ({
        id: e.id,
        title: e.title || e.id,
        number: e.episodeNumber,
        season: seasons.find((s) => s.id === e.seasonId)?.seasonNumber,
      }));
    const events = approved('timeline-event')
      .filter((e) => belongs(e) && e.layer === 'outer' && e.assertionType === 'objective-event')
      .map((e) => ({ date: e.fictionalDate, title: e.title }));
    const assets = records
      .filter(
        (r) => r.kind === 'visual-asset' && belongs(r.data) && r.data.archive?.publicDisplayApproved === true,
      )
      .map(({ data: a }) => {
        const ext = path.extname(a.path).toLowerCase();
        if (!extensions[a.archive.medium]?.includes(ext)) throw Error('Unsupported file for ' + a.id);
        const file = a.id + ext;
        media.set(file, a.path);
        return {
          ...a.archive,
          id: a.id,
          file,
          version: a.version,
          refs: a.entityRefs,
          date: a.createdAt,
          previous: a.supersedes,
          canon: a.canonStatus,
        };
      });
    return {
      id: series.id,
      title: series.officialTitle || series.id,
      premise: series.premise,
      audience: series.targetAudience,
      characters,
      episodes,
      events,
      assets,
    };
  });
  return { productions, media };
}
