import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { sha256, type CanonRecord, type Issue } from './repo.js';
import { sortKey } from './dates.js';

/**
 * Derived navigation indexes. NOT canon: always regenerable from data/.
 * Output must be deterministic (no timestamps) so staleness is detectable.
 */
export function buildIndexes(records: CanonRecord[]): Record<string, unknown> {
  const sorted = [...records].sort((a, b) => a.kind.localeCompare(b.kind) || a.data.id.localeCompare(b.data.id));
  const name = (d: Record<string, any>): string | null => d.fullName ?? d.officialTitle ?? d.name ?? d.title ?? null;

  const entities = sorted.map((r) => ({
    id: r.data.id as string,
    kind: r.kind,
    name: name(r.data),
    canonStatus: r.data.canonStatus as string,
    animatedSeriesId: (r.data.animatedSeriesId as string | null | undefined) ?? null,
    file: r.file,
  }));

  const episodeRecords = records.filter((r) => r.kind === 'episode').sort((a, b) => a.data.episodeNumber - b.data.episodeNumber);
  const numbers = new Set<number>(episodeRecords.map((r) => r.data.episodeNumber as number));
  const maxNumber = episodeRecords.length ? Math.max(...numbers) : 0;
  const missingNumbers: number[] = [];
  for (let n = 1; n <= maxNumber; n++) if (!numbers.has(n)) missingNumbers.push(n);

  const episodes = {
    count: episodeRecords.length,
    maxNumber,
    missingNumbers,
    episodes: episodeRecords.map((r) => ({
      id: r.data.id, number: r.data.episodeNumber, title: r.data.title,
      fictionalDate: r.data.fictionalDate, startTime: r.data.startTime,
      canonization: r.data.canonization?.status ?? null, file: r.file,
    })),
  };

  const timelineEvents = records
    .filter((r) => r.kind === 'timeline-event')
    .map((r) => ({
      id: r.data.id, title: r.data.title, layer: r.data.layer, animatedSeriesId: r.data.animatedSeriesId ?? null,
      fictionalDate: r.data.fictionalDate ?? null, startTime: r.data.startTime ?? null,
      assertionType: r.data.assertionType, canonStatus: r.data.canonStatus,
    }))
    .sort((a, b) => {
      const ka = sortKey(a.fictionalDate, a.startTime);
      const kb = sortKey(b.fictionalDate, b.startTime);
      if (ka === null && kb === null) return a.id.localeCompare(b.id);
      if (ka === null) return 1;
      if (kb === null) return -1;
      return ka.localeCompare(kb) || a.id.localeCompare(b.id);
    });

  const counts: Record<string, number> = {};
  for (const r of records) counts[r.kind] = (counts[r.kind] ?? 0) + 1;
  const sourceHash = sha256(sorted.map((r) => `${r.file}:${r.fileHash}`).join('\n'));

  return {
    'manifest.json': { schemaVersion: 1, note: 'Derived data. Regenerate with `npm run canon:prepare`. Not canon.', counts, sourceHash },
    'entities.json': { entities },
    'episodes.json': episodes,
    'timeline.json': { events: timelineEvents },
  };
}

const serialize = (v: unknown): string => JSON.stringify(v, null, 2) + '\n';

export function writeIndexes(root: string, records: CanonRecord[]): string[] {
  const dir = path.join(root, 'index');
  mkdirSync(dir, { recursive: true });
  const built = buildIndexes(records);
  for (const [file, content] of Object.entries(built)) writeFileSync(path.join(dir, file), serialize(content));
  return Object.keys(built);
}

export function checkIndexes(root: string, records: CanonRecord[]): Issue[] {
  const issues: Issue[] = [];
  for (const [file, content] of Object.entries(buildIndexes(records))) {
    const full = path.join(root, 'index', file);
    const rel = `index/${file}`;
    if (!existsSync(full)) {
      issues.push({ level: 'error', code: 'index-missing', message: 'Generated index missing. Run `npm run canon:prepare`.', file: rel });
    } else if (readFileSync(full, 'utf8') !== serialize(content)) {
      issues.push({ level: 'error', code: 'index-stale', message: 'Generated index is stale. Run `npm run canon:prepare`.', file: rel });
    }
  }
  return issues;
}
