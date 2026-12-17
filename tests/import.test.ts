import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { parseDateLine, parseGoogleDoc } from '../scripts/lib/episode-parser.js';
import { importEpisodes } from '../scripts/lib/import-episodes.js';
import { validateRepo } from '../scripts/lib/validate.js';
import { writeIndexes } from '../scripts/lib/indexes.js';
import { doc, episode, h1, p } from './helpers/gdoc.js';
import { tmpRepo, writeText } from './helpers/repo.js';

const E1 = episode(1, 'Título um', '15 de março de 2027, segunda-feira, 9h30', 'Burbank, Califórnia.', [
  'Primeiro parágrafo com *ênfase* literal.',
  [{ text: 'Ele disse: ' }, { text: 'não', italic: true }, { text: ' e ' }, { text: 'sim', bold: true }, { text: '.' }],
  '10h15',
  '— Olá — disse Ana.',
]);
const E2 = episode(2, 'Título dois', '16 de março de 2027, terça-feira, 14h', 'Atlanta, Geórgia.', ['Corpo dois.']);

const run = (root: string, d: ReturnType<typeof doc>, dryRun = false) =>
  importEpisodes({ root, documentId: 'scratch-document', doc: d, dryRun, now: new Date('2027-01-02T00:00:00Z') });

describe('parseDateLine', () => {
  it('parses date, weekday and time variants', () => {
    expect(parseDateLine('15 de março de 2027, segunda-feira, 9h30').value).toEqual({ date: '2027-03-15', weekday: 'segunda-feira', time: '09:30' });
    expect(parseDateLine('1º de abril de 2027, quinta-feira, às 14h.').value?.time).toBe('14:00');
    expect(parseDateLine('5 de maio de 2027, 08:05').value).toEqual({ date: '2027-05-05', weekday: null, time: '08:05' });
  });
  it('rejects wrong weekday, impossible dates, unknown months and junk', () => {
    expect(parseDateLine('15 de março de 2027, terça-feira, 9h30').error).toMatch(/Weekday/);
    expect(parseDateLine('30 de fevereiro de 2027, 9h').error).toMatch(/real calendar/);
    expect(parseDateLine('15 de marte de 2027').error).toMatch(/month/);
    expect(parseDateLine('amanhã cedo').error).toBeTruthy();
    expect(parseDateLine('15 de março de 2027, 25h00').error).toMatch(/time/i);
  });
});

describe('parseGoogleDoc', () => {
  it('splits episodes on Heading 1, keeps timestamps as body text and preserves emphasis', () => {
    const r = parseGoogleDoc(doc([...E1, ...E2]));
    expect(r.episodes.map((e) => e.number)).toEqual([1, 2]);
    const e1 = r.episodes[0]!;
    expect(e1.title).toBe('Título um');
    expect(e1.fictionalDate).toBe('2027-03-15');
    expect(e1.startTime).toBe('09:30');
    expect(e1.locationText).toBe('Burbank, Califórnia');
    expect(e1.bodyMarkdown).toBe(['Primeiro parágrafo com \\*ênfase\\* literal.', 'Ele disse: *não* e **sim**.', '10h15', '— Olá — disse Ana.'].join('\n\n'));
    expect(e1.valid).toBe(true);
  });
  it('does not treat non-Heading-1 episode-looking text as a boundary', () => {
    const r = parseGoogleDoc(doc([...E1, p('Episódio 002: parece título mas é parágrafo')]));
    expect(r.episodes).toHaveLength(1);
    expect(r.episodes[0]!.bodyMarkdown).toContain('Episódio 002');
  });
  it('flags unrecognized Heading 1 without swallowing it into the previous episode', () => {
    const r = parseGoogleDoc(doc([...E1, h1('Notas do autor'), p('não importar')]));
    expect(r.issues.some((i) => i.code === 'unrecognized-heading')).toBe(true);
    expect(r.episodes[0]!.bodyMarkdown).not.toContain('não importar');
  });
  it('detects duplicates, missing episodes and out-of-order numbers', () => {
    const e4 = episode(4, 'Quatro', '17 de março de 2027, quarta-feira, 9h', 'X.', ['c']);
    const r = parseGoogleDoc(doc([...E1, ...e4, ...E1]));
    expect(r.episodes.filter((e) => e.number === 1).every((e) => !e.valid)).toBe(true);
    expect(r.missingNumbers).toEqual([2, 3]);
    const o = parseGoogleDoc(doc([...E2, ...E1]));
    expect(o.issues.some((i) => i.code === 'out-of-order')).toBe(true);
  });
  it('supports numbers beyond 999', () => {
    const r = parseGoogleDoc(doc(episode(1234, 'Mil', '15 de março de 2027, segunda-feira, 9h', 'X.', ['c'])));
    expect(r.episodes[0]!.number).toBe(1234);
  });
  it('produces stable hashes that change with content', () => {
    const a = parseGoogleDoc(doc(E1)).episodes[0]!.contentHash;
    expect(parseGoogleDoc(doc(E1)).episodes[0]!.contentHash).toBe(a);
    const changed = episode(1, 'Título um', '15 de março de 2027, segunda-feira, 9h30', 'Burbank, Califórnia.', ['outro texto']);
    expect(parseGoogleDoc(doc(changed)).episodes[0]!.contentHash).not.toBe(a);
  });
  it('marks episodes with bad headers invalid', () => {
    const bad = episode(5, 'Ruim', '15 de março de 2027, terça-feira, 9h', 'X.', ['c']);
    expect(parseGoogleDoc(doc(bad)).episodes[0]!.valid).toBe(false);
    expect(parseGoogleDoc(doc([h1('Episódio 006: Sem cabeçalho')])).episodes[0]!.issues.map((i) => i.code)).toContain('dateline-missing');
  });
});

describe('importEpisodes', () => {
  it('creates records that pass canon validation, and is idempotent', () => {
    const root = tmpRepo();
    const first = run(root, doc([...E1, ...E2]));
    expect(first.counts).toMatchObject({ created: 2, skipped: 0 });
    expect(existsSync(path.join(root, 'data/episodes/episode-001.json'))).toBe(true);
    writeIndexes(root, validateRepo({ root, checkIndex: false }).records);
    expect(validateRepo({ root }).issues.filter((i) => i.level === 'error')).toEqual([]);

    const before = readFileSync(path.join(root, 'data/episodes/episode-001.json'), 'utf8');
    const second = run(root, doc([...E1, ...E2]), false);
    expect(second.counts).toMatchObject({ created: 0, unchanged: 2 });
    expect(readFileSync(path.join(root, 'data/episodes/episode-001.json'), 'utf8')).toBe(before);
  });
  it('does not write anything on dry run', () => {
    const root = tmpRepo();
    run(root, doc(E1), true);
    expect(existsSync(path.join(root, 'data'))).toBe(false);
  });
  it('detects rewrites, keeps the id and history, and flags canonization for review', () => {
    const root = tmpRepo();
    run(root, doc(E1));
    const file = path.join(root, 'data/episodes/episode-001.json');
    const rec = JSON.parse(readFileSync(file, 'utf8'));
    const oldHash = rec.source.contentHash;
    rec.canonization = { status: 'complete', lastCanonizedHash: oldHash };
    rec.characterIds = [];
    writeText(root, 'data/episodes/episode-001.json', JSON.stringify(rec, null, 2));

    const rewritten = episode(1, 'Título um', '15 de março de 2027, segunda-feira, 9h30', 'Burbank, Califórnia.', ['Texto reescrito.']);
    const r = run(root, doc(rewritten, 'synthetic-rev-2'));
    expect(r.counts.rewritten).toBe(1);
    expect(r.results[0]!.changed).toContain('content');
    const after = JSON.parse(readFileSync(file, 'utf8'));
    expect(after.id).toBe('episode-001');
    expect(after.revisions).toHaveLength(1);
    expect(after.revisions[0].contentHash).toBe(oldHash);
    expect(after.canonization).toEqual({ status: 'needs-review', lastCanonizedHash: oldHash });
    expect(readFileSync(path.join(root, 'data/episodes/content/episode-001.md'), 'utf8')).toContain('Texto reescrito.');
  });
  it('skips invalid and duplicate episodes without overwriting existing valid content', () => {
    const root = tmpRepo();
    run(root, doc(E1));
    const file = path.join(root, 'data/episodes/episode-001.json');
    const before = readFileSync(file, 'utf8');
    const badWeekday = episode(1, 'Título um', '15 de março de 2027, terça-feira, 9h30', 'Burbank.', ['quebrado']);
    const r1 = run(root, doc(badWeekday));
    expect(r1.counts.skipped).toBe(1);
    expect(r1.errors).toBeGreaterThan(0);
    expect(readFileSync(file, 'utf8')).toBe(before);
    const r2 = run(root, doc([...E1, ...E1]));
    expect(r2.counts.skipped).toBe(2);
    expect(readFileSync(file, 'utf8')).toBe(before);
  });
  it('refuses to touch records imported from another document and reports absent episodes', () => {
    const root = tmpRepo();
    run(root, doc([...E1, ...E2]));
    const r = importEpisodes({ root, documentId: 'another-document', doc: doc(E1), now: new Date('2027-01-02T00:00:00Z') });
    expect(r.counts.skipped).toBe(1);
    expect(r.results[0]!.issues[0]!.code).toBe('document-mismatch');
    const r2 = run(root, doc(E1));
    expect(r2.absentFromDocument).toEqual(['episode-002']);
    expect(existsSync(path.join(root, 'data/episodes/episode-002.json'))).toBe(true);
  });
  it('repairs a missing content file', () => {
    const root = tmpRepo();
    run(root, doc(E1));
    writeText(root, 'data/episodes/content/episode-001.md', 'corrupted');
    expect(run(root, doc(E1)).counts.repaired).toBe(1);
    expect(validateRepo({ root, checkIndex: false }).errors).toBe(0);
  });
  it('writes only expected files', () => {
    const root = tmpRepo();
    run(root, doc(E1));
    expect(readdirSync(path.join(root, 'data/episodes')).sort()).toEqual(['content', 'episode-001.json']);
  });
});
