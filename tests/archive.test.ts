import { describe, expect, it } from 'vitest';
import { catalog } from '../scripts/lib/archive.js';
import { validateRepo } from '../scripts/lib/validate.js';
import { base, sha, tmpRepo, writeJson, writeText } from './helpers/repo.js';

function fixture() {
  const root = tmpRepo();
  const approved = { canonStatus: 'APPROVED', sources: [{ ref: 'brief' }] };
  writeJson(
    root,
    'data/sources/brief.json',
    base('brief', {
      canonStatus: 'APPROVED',
      sourceType: 'user-decision',
      visibility: 'public',
      date: null,
      title: 'Test',
    }),
  );
  for (const id of ['one', 'two']) {
    writeJson(root, 'data/animated-series/' + id + '.json', base(id, { ...approved, officialTitle: id }));
  }
  function add(version: number, visible = true, changes = {}) {
    const id = 'one-art-v' + version;
    const path = 'assets/animated-series/one/concept-art/' + id + '.png';
    writeText(root, path, id);
    writeJson(
      root,
      'data/visual-assets/' + id + '.json',
      base(id, {
        animatedSeriesId: 'one',
        entityRefs: [],
        assetType: 'concept-art',
        path,
        sha256: sha(id),
        createdAt: null,
        approvalStatus: 'experimental',
        version,
        archive: {
          publicDisplayApproved: visible,
          title: id,
          description: id,
          category: 'designs',
          status: 'Exploration',
          creator: null,
          medium: 'image',
        },
        ...changes,
      }),
    );
  }
  return { add, check: () => validateRepo({ root, checkIndex: false }) };
}

describe('production archive', () => {
  it('keeps revisions, separates series and excludes uncleared files', () => {
    const { add, check } = fixture();
    add(1);
    add(2, true, { supersedes: 'one-art-v1' });
    add(3, false, { supersedes: 'one-art-v2' });
    const result = check();
    expect(result.issues).toEqual([]);
    const { productions, media } = catalog(result.records);
    expect(productions.map((s) => s.assets.length)).toEqual([2, 0]);
    expect(productions[0]?.assets[1].previous).toBe('one-art-v1');
    expect([...media.keys()]).toEqual(['one-art-v1.png', 'one-art-v2.png']);
  });
  it('rejects inconsistent status, dates, missing hashes and reversed revision history', () => {
    const { add, check } = fixture();
    add(1, true, { createdAt: '2028-01-01' });
    add(2, true, {
      createdAt: '2026-01-01',
      supersedes: 'one-art-v1',
      sha256: null,
      approvalStatus: 'approved',
    });
    expect(check().issues.map((i) => i.code)).toEqual(
      expect.arrayContaining(['archive-date', 'archive-history', 'archive-status', 'archive-metadata']),
    );
  });
});
