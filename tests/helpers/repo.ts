import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';

export const sha = (s: string | Buffer) => createHash('sha256').update(s).digest('hex');

export function tmpRepo(): string {
  return mkdtempSync(path.join(tmpdir(), 'fdq-'));
}

export function writeJson(root: string, rel: string, data: unknown): void {
  const full = path.join(root, rel);
  mkdirSync(path.dirname(full), { recursive: true });
  writeFileSync(full, JSON.stringify(data, null, 2) + '\n');
}

export function writeText(root: string, rel: string, text: string | Buffer): void {
  const full = path.join(root, rel);
  mkdirSync(path.dirname(full), { recursive: true });
  writeFileSync(full, text);
}

/** Synthetic canonical-shaped records for validator tests. Only ever written to temp dirs. */
export function episodeRecord(n: number, over: Record<string, unknown> = {}): { id: string; record: Record<string, any>; md: string } {
  const id = `episode-${String(n).padStart(3, '0')}`;
  const md = `Synthetic body ${n}.\n`;
  const hash = sha(`hash-${n}`);
  return {
    id, md,
    record: {
      id, canonStatus: 'APPROVED', sources: [], episodeNumber: n, title: `Synthetic ${n}`, language: 'pt-BR',
      fictionalDate: '2027-03-15', weekday: 'segunda-feira', startTime: '09:30', locationText: 'Synthetic place',
      content: { format: 'markdown', path: `data/episodes/content/${id}.md`, sha256: sha(md), wordCount: 3 },
      source: { type: 'google-docs', documentId: 'real-looking-id', revisionId: null, contentHash: hash, importedAt: '2027-01-01T00:00:00.000Z' },
      locationIds: [], characterIds: [], organizationIds: [], animatedSeriesIds: [], timelineEventIds: [],
      canonization: { status: 'not-started', lastCanonizedHash: null },
      ...over,
    },
  };
}

export function addEpisode(root: string, n: number, over: Record<string, unknown> = {}): void {
  const { id, record, md } = episodeRecord(n, over);
  writeJson(root, `data/episodes/${id}.json`, record);
  writeText(root, `data/episodes/content/${id}.md`, md);
}

export const base = (id: string, extra: Record<string, unknown> = {}) => ({
  id, canonStatus: 'PROPOSED', sources: [], ...extra,
});
