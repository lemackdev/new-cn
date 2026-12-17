import { describe, expect, it } from 'vitest';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { validateRepo } from '../scripts/lib/validate.js';
import { writeIndexes } from '../scripts/lib/indexes.js';
import { addEpisode, base, sha, tmpRepo, writeJson, writeText } from './helpers/repo.js';

const codes = (root: string, checkIndex = false) => validateRepo({ root, checkIndex }).issues.filter((i) => i.level === 'error').map((i) => i.code);

describe('validateRepo: empty and valid data', () => {
  it('passes on a completely empty repository', () => {
    const root = tmpRepo();
    expect(validateRepo({ root, checkIndex: false }).errors).toBe(0);
  });
  it('passes on empty data once indexes are generated, and the real repo directories are empty-safe', () => {
    const root = tmpRepo();
    mkdirSync(path.join(root, 'data', 'episodes'), { recursive: true });
    writeIndexes(root, []);
    expect(validateRepo({ root }).errors).toBe(0);
  });
  it('accepts valid episodes with ids beyond 999', () => {
    const root = tmpRepo();
    addEpisode(root, 1);
    addEpisode(root, 2, { fictionalDate: '2027-03-16', weekday: 'terça-feira' });
    addEpisode(root, 1000, { fictionalDate: '2030-01-01', weekday: 'terça-feira' });
    const r = validateRepo({ root, checkIndex: false });
    expect(r.issues.filter((i) => i.level === 'error')).toEqual([]);
    expect(r.issues.some((i) => i.code === 'missing-episode')).toBe(true); // gap 3..999 is only a warning
  });
  it('accepts explicitly unknown values', () => {
    const root = tmpRepo();
    addEpisode(root, 1, { fictionalDate: null, weekday: null, startTime: null, locationText: 'TBD' });
    expect(codes(root)).toEqual([]);
  });
});

describe('validateRepo: invalid records', () => {
  it('rejects schema violations and unknown fields', () => {
    const root = tmpRepo();
    writeJson(root, 'data/characters/ana.json', base('ana', { fullName: 'Ana', surprise: true }));
    expect(codes(root)).toContain('schema');
  });
  it('rejects non-kebab ids, wrong filenames and duplicate ids', () => {
    const root = tmpRepo();
    writeJson(root, 'data/characters/Bad_Id.json', base('Bad_Id', { fullName: 'X' }));
    writeJson(root, 'data/characters/a.json', base('same', { fullName: 'A' }));
    writeJson(root, 'data/organizations/b.json', base('same', { name: 'B' }));
    const c = codes(root);
    expect(c).toContain('schema');
    expect(c).toContain('filename-id');
    expect(c).toContain('duplicate-id');
  });
  it('rejects broken JSON', () => {
    const root = tmpRepo();
    writeText(root, 'data/characters/x.json', '{ nope');
    expect(codes(root)).toContain('json-parse');
  });
  it('detects missing references and wrong kinds', () => {
    const root = tmpRepo();
    writeJson(root, 'data/characters/ana.json', base('ana', { fullName: 'Ana', employmentHistory: [{ organizationId: 'ghost', role: 'x', from: null, to: null }] }));
    writeJson(root, 'data/locations/loc.json', base('loc', { name: 'L' }));
    writeJson(root, 'data/characters/bia.json', base('bia', { fullName: 'Bia', employmentHistory: [{ organizationId: 'loc', role: 'x', from: null, to: null }] }));
    const c = codes(root);
    expect(c).toContain('missing-ref');
    expect(c).toContain('wrong-kind-ref');
  });
  it('checks episode numbering, duplicates and id/number agreement', () => {
    const root = tmpRepo();
    addEpisode(root, 1);
    writeJson(root, 'data/episodes/episode-002.json', { ...JSON.parse(JSON.stringify(require_ep(2))), episodeNumber: 1 });
    writeText(root, 'data/episodes/content/episode-002.md', 'Synthetic body 2.\n');
    const c = codes(root);
    expect(c).toContain('episode-id');
    expect(c).toContain('duplicate-episode-number');
  });
  it('checks weekday vs date and impossible dates', () => {
    const root = tmpRepo();
    addEpisode(root, 1, { weekday: 'terça-feira' }); // 2027-03-15 is a Monday
    addEpisode(root, 2, { fictionalDate: '2027-02-30', weekday: null });
    const c = codes(root);
    expect(c).toContain('weekday-mismatch');
    expect(c).toContain('invalid-date');
  });
  it('detects episode chronology errors unless nonLinear', () => {
    const root = tmpRepo();
    addEpisode(root, 1, { fictionalDate: '2027-03-20', weekday: 'sábado' });
    addEpisode(root, 2, { fictionalDate: '2027-03-15' });
    expect(codes(root)).toContain('episode-chronology');
    addEpisode(root, 2, { fictionalDate: '2027-03-15', nonLinear: true });
    expect(codes(root)).not.toContain('episode-chronology');
  });
  it('detects tampered episode content and stale canonization', () => {
    const root = tmpRepo();
    addEpisode(root, 1);
    writeText(root, 'data/episodes/content/episode-001.md', 'changed\n');
    addEpisode(root, 2, { canonization: { status: 'complete', lastCanonizedHash: sha('old') } });
    const c = codes(root);
    expect(c).toContain('content-hash');
    expect(c).toContain('canonization-stale');
  });
  it('rejects synthetic fixture data inside data/', () => {
    const root = tmpRepo();
    addEpisode(root, 1, { source: { type: 'google-docs', documentId: 'synthetic-fixture-document', revisionId: null, contentHash: sha('x'), importedAt: '2027-01-01T00:00:00.000Z' } });
    expect(codes(root)).toContain('synthetic-in-canon');
  });
  it('requires provenance for APPROVED and retcon ids for RETCONNED', () => {
    const root = tmpRepo();
    writeJson(root, 'data/characters/ana.json', { id: 'ana', canonStatus: 'APPROVED', sources: [], fullName: 'Ana' });
    writeJson(root, 'data/characters/bia.json', { id: 'bia', canonStatus: 'RETCONNED', sources: [], fullName: 'Bia' });
    const c = codes(root);
    expect(c).toContain('no-provenance');
    expect(c).toContain('retcon-missing');
  });
  it('does not let APPROVED records rest on a rejected source', () => {
    const root = tmpRepo();
    writeJson(root, 'data/sources/idea.json', { id: 'idea', canonStatus: 'REJECTED', sources: [], sourceType: 'user-decision', title: 't', date: null, visibility: 'public' });
    writeJson(root, 'data/characters/ana.json', { id: 'ana', canonStatus: 'APPROVED', sources: [{ ref: 'idea' }], fullName: 'Ana' });
    expect(codes(root)).toContain('canon-source-status');
  });
});

describe('validateRepo: animated universe boundaries', () => {
  const series = (root: string, id: string) => writeJson(root, `data/animated-series/${id}.json`, base(id, { officialTitle: 'TBD', productionStatus: 'TBD' }));
  const ch = (root: string, s: string, slug: string, extra: Record<string, unknown> = {}) =>
    writeJson(root, `data/animated-characters/${s}/${s}-${slug}.json`, base(`${s}-${slug}`, { animatedSeriesId: s, slug, fullName: 'Same Name', ...extra }));

  it('allows identical character names in different series', () => {
    const root = tmpRepo();
    series(root, 'series-a'); series(root, 'series-b');
    ch(root, 'series-a', 'kiwi'); ch(root, 'series-b', 'kiwi');
    expect(codes(root)).toEqual([]);
  });
  it('rejects ids that do not follow <series>-<slug>', () => {
    const root = tmpRepo();
    series(root, 'series-a');
    writeJson(root, 'data/animated-characters/kiwi.json', base('kiwi', { animatedSeriesId: 'series-a', slug: 'kiwi', fullName: 'K' }));
    expect(codes(root)).toContain('scoped-id');
  });
  it('rejects characters of an unknown series', () => {
    const root = tmpRepo();
    ch(root, 'series-z', 'kiwi');
    expect(codes(root)).toContain('missing-ref');
  });
  it('rejects cross-series references and mixed-layer relationships', () => {
    const root = tmpRepo();
    series(root, 'series-a'); series(root, 'series-b');
    ch(root, 'series-a', 'kiwi'); ch(root, 'series-b', 'zed');
    writeJson(root, 'data/animated-series/series-a.json', base('series-a', { officialTitle: 'TBD', productionStatus: 'TBD', mainCharacterIds: ['series-b-zed'] }));
    writeJson(root, 'data/characters/ana.json', base('ana', { fullName: 'Ana' }));
    writeJson(root, 'data/relationships/r1.json', base('r1', { participantIds: ['series-a-kiwi', 'series-b-zed'], animatedSeriesId: 'series-a', category: 'friendship', states: [] }));
    writeJson(root, 'data/relationships/r2.json', base('r2', { participantIds: ['series-a-kiwi', 'ana'], animatedSeriesId: 'series-a', category: 'friendship', states: [] }));
    const r = validateRepo({ root, checkIndex: false }).issues.filter((i) => i.code === 'universe-boundary');
    expect(r.length).toBeGreaterThanOrEqual(3);
  });
  it('keeps outer records from referencing animated characters directly', () => {
    const root = tmpRepo();
    series(root, 'series-a'); ch(root, 'series-a', 'kiwi');
    writeJson(root, 'data/characters/ana.json', base('ana', { fullName: 'Ana', familyRelationshipIds: ['series-a-kiwi'] }));
    expect(codes(root)).toContain('wrong-kind-ref');
  });
});

describe('validateRepo: timeline, production and assets', () => {
  it('validates timeline ordering and layer rules', () => {
    const root = tmpRepo();
    const ev = (id: string, date: string, extra: Record<string, unknown> = {}) =>
      writeJson(root, `data/timeline/${id}.json`, base(id, { title: id, layer: 'outer', fictionalDate: date, datePrecision: 'exact', assertionType: 'objective-event', ...extra }));
    ev('e1', '2027-03-20'); ev('e2', '2027-03-10', { after: ['e1'] });
    ev('e3', '2027-03-10', { layer: 'inner' });
    const c = codes(root);
    expect(c).toContain('timeline-order');
    expect(c).toContain('universe-boundary');
  });
  it('requires currentStage to match the latest milestone; stage regression is allowed', () => {
    const root = tmpRepo();
    writeJson(root, 'data/animated-series/s.json', base('s', { officialTitle: 'TBD', productionStatus: 'TBD' }));
    const ms = (stage: string, date: string) => ({ stage, date, sources: [] });
    writeJson(root, 'data/production-projects/p1.json', base('p1', { animatedSeriesId: 's', scope: 'series', currentStage: 'pilot-review', milestones: [ms('concept', '2027-01-01'), ms('pilot-production', '2027-02-01'), ms('development', '2027-03-01')] }));
    writeJson(root, 'data/production-projects/p2.json', base('p2', { animatedSeriesId: 's', scope: 'series', currentStage: 'development', milestones: [ms('concept', '2027-01-01'), ms('pilot-production', '2027-02-01'), ms('development', '2027-03-01')] }));
    const r = validateRepo({ root, checkIndex: false }).issues.filter((i) => i.level === 'error');
    expect(r.map((i) => i.code)).toEqual(['stage-mismatch']);
    expect(r[0]?.file).toContain('p1.json');
  });
  it('rejects invalid production stages and out-of-order milestones', () => {
    const root = tmpRepo();
    writeJson(root, 'data/animated-series/s.json', base('s', { officialTitle: 'TBD', productionStatus: 'TBD' }));
    writeJson(root, 'data/production-projects/p1.json', base('p1', { animatedSeriesId: 's', scope: 'series', currentStage: 'shipped', milestones: [] }));
    writeJson(root, 'data/production-projects/p2.json', base('p2', { animatedSeriesId: 's', scope: 'series', currentStage: 'pitch', milestones: [{ stage: 'concept', date: '2027-05-01', sources: [] }, { stage: 'pitch', date: '2027-04-01', sources: [] }] }));
    const c = codes(root);
    expect(c).toContain('schema');
    expect(c).toContain('milestone-order');
  });
  it('checks asset files, hashes, privacy and approved-asset supersession', () => {
    const root = tmpRepo();
    writeJson(root, 'data/animated-series/s.json', base('s', { officialTitle: 'TBD', productionStatus: 'TBD' }));
    writeText(root, 'assets/animated-series/s/model-sheets/a.png', 'png-a');
    const asset = (id: string, extra: Record<string, unknown>) =>
      writeJson(root, `data/visual-assets/${id}.json`, base(id, { entityRefs: [], animatedSeriesId: 's', assetType: 'model-sheet', approvalStatus: 'approved', version: 1, createdAt: '2027-01-01', ...extra }));
    asset('a1', { path: 'assets/animated-series/s/model-sheets/a.png', sha256: sha('png-a') });
    asset('a2', { path: 'assets/animated-series/s/model-sheets/missing.png' });
    asset('a3', { path: 'assets/animated-series/s/model-sheets/a.png', sha256: sha('different') });
    asset('a4', { path: 'assets/branding/x.png' });
    asset('a5', { path: 'assets/animated-series/s/private/p.png' });
    asset('a6', { path: 'assets/animated-series/s/model-sheets/a.png', version: 2, supersedes: 'a1' });
    const c = codes(root);
    for (const code of ['asset-missing', 'asset-hash', 'asset-path', 'asset-private', 'asset-duplicate-path', 'asset-overwrite']) expect(c).toContain(code);
  });
});

describe('validateRepo: generated indexes', () => {
  it('reports missing and stale indexes', () => {
    const root = tmpRepo();
    addEpisode(root, 1);
    expect(codes(root, true)).toContain('index-missing');
    writeIndexes(root, validateRepo({ root, checkIndex: false }).records);
    expect(codes(root, true)).toEqual([]);
    addEpisode(root, 2, { fictionalDate: '2027-03-16', weekday: 'terça-feira' });
    expect(codes(root, true)).toContain('index-stale');
  });
});

function require_ep(n: number) {
  const id = `episode-${String(n).padStart(3, '0')}`;
  return {
    id, canonStatus: 'APPROVED', sources: [], episodeNumber: n, title: 't', language: 'pt-BR', fictionalDate: '2027-03-16', weekday: 'terça-feira', startTime: '09:30', locationText: 'x',
    content: { format: 'markdown', path: `data/episodes/content/${id}.md`, sha256: sha('Synthetic body 2.\n'), wordCount: 3 },
    source: { type: 'google-docs', documentId: 'd', revisionId: null, contentHash: sha('h'), importedAt: '2027-01-01T00:00:00.000Z' },
    canonization: { status: 'not-started', lastCanonizedHash: null },
  };
}
