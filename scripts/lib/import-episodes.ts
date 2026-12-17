import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { buildAjv } from './validate.js';
import { parseGoogleDoc, type GoogleDoc, type ParseIssue, type ParsedEpisode } from './episode-parser.js';
import { REPO_ROOT, sha256 } from './repo.js';

export type ImportAction = 'created' | 'unchanged' | 'rewritten' | 'repaired' | 'skipped';

export interface EpisodeResult {
  number: number;
  id: string;
  action: ImportAction;
  contentHash: string;
  changed?: string[];
  issues: ParseIssue[];
}

export interface ImportReport {
  documentId: string;
  revisionId: string | null;
  dryRun: boolean;
  results: EpisodeResult[];
  missingNumbers: number[];
  /** Episode records on disk whose number is no longer in the document. Never deleted automatically. */
  absentFromDocument: string[];
  issues: ParseIssue[];
  counts: Record<ImportAction, number>;
  errors: number;
  warnings: number;
}

export interface ImportOptions {
  root?: string;
  schemasDir?: string;
  documentId: string;
  doc: GoogleDoc;
  dryRun?: boolean;
  now?: Date;
}

const episodeId = (n: number) => `episode-${String(n).padStart(3, '0')}`;

function atomicWrite(file: string, content: string): void {
  mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp-${process.pid}`;
  writeFileSync(tmp, content);
  renameSync(tmp, file);
}

const json = (v: unknown) => JSON.stringify(v, null, 2) + '\n';

/**
 * Imports parsed episodes into data/episodes. Idempotent: unchanged episodes write nothing.
 * Invalid or conflicting episodes are skipped and their existing files are left untouched.
 * Imports episode text and metadata only; it never fills canon fields (that is canonization).
 */
export function importEpisodes(opts: ImportOptions): ImportReport {
  const root = opts.root ?? REPO_ROOT;
  const now = (opts.now ?? new Date()).toISOString();
  const parsed = parseGoogleDoc(opts.doc);
  const validate = buildAjv(opts.schemasDir ?? path.join(REPO_ROOT, 'schemas')).getSchema('https://fora-do-quadro.local/schemas/episode.schema.json');
  if (!validate) throw new Error('episode schema not found');
  const revisionId = opts.doc.revisionId ?? null;
  const epDir = path.join(root, 'data', 'episodes');
  const contentDir = path.join(epDir, 'content');

  const results: EpisodeResult[] = [];
  const writes: Array<{ file: string; content: string }> = [];

  for (const ep of [...parsed.episodes].sort((a, b) => a.order - b.order)) {
    const id = episodeId(ep.number);
    const issues = [...ep.issues];
    const skip = (code: string, message: string) => {
      issues.push({ level: 'error', code, message, episodeNumber: ep.number });
      results.push({ number: ep.number, id, action: 'skipped', contentHash: ep.contentHash, issues });
    };
    if (!ep.valid) { results.push({ number: ep.number, id, action: 'skipped', contentHash: ep.contentHash, issues }); continue; }

    const recordFile = path.join(epDir, `${id}.json`);
    const mdRel = `data/episodes/content/${id}.md`;
    const mdContent = `${ep.bodyMarkdown}\n`;
    const mdHash = sha256(mdContent);
    let existing: Record<string, any> | null = null;
    if (existsSync(recordFile)) {
      try { existing = JSON.parse(readFileSync(recordFile, 'utf8')); }
      catch { skip('existing-unreadable', `${id}.json exists but is not valid JSON; left untouched`); continue; }
      if (existing?.source?.documentId !== opts.documentId) {
        skip('document-mismatch', `${id}.json was imported from a different document (${String(existing?.source?.documentId)}); left untouched`);
        continue;
      }
    }

    const source = { type: 'google-docs', documentId: opts.documentId, revisionId, contentHash: ep.contentHash, importedAt: now };
    const base = {
      title: ep.title, language: 'pt-BR', fictionalDate: ep.fictionalDate, weekday: ep.weekday, startTime: ep.startTime,
      dateLineText: ep.dateLineText, locationText: ep.locationText,
      content: { format: 'markdown', path: mdRel, sha256: mdHash, wordCount: ep.wordCount },
    };

    let record: Record<string, any>;
    let action: ImportAction;
    let changed: string[] | undefined;
    if (!existing) {
      action = 'created';
      record = {
        id, canonStatus: 'APPROVED', sources: [], episodeNumber: ep.number, ...base, source,
        locationIds: [], characterIds: [], organizationIds: [], animatedSeriesIds: [], timelineEventIds: [],
        canonization: { status: 'not-started', lastCanonizedHash: null },
      };
    } else if (existing.source.contentHash === ep.contentHash) {
      const mdFile = path.join(contentDir, `${id}.md`);
      if (existsSync(mdFile) && sha256(readFileSync(mdFile)) === mdHash) { results.push({ number: ep.number, id, action: 'unchanged', contentHash: ep.contentHash, issues }); continue; }
      action = 'repaired';
      record = { ...existing, content: base.content };
    } else {
      action = 'rewritten';
      changed = (['title', 'fictionalDate', 'weekday', 'startTime', 'locationText'] as const).filter((k) => existing?.[k] !== base[k]);
      const oldMd = existsSync(path.join(contentDir, `${id}.md`)) ? readFileSync(path.join(contentDir, `${id}.md`), 'utf8') : null;
      if (oldMd !== mdContent) changed.push('content');
      const prevCanon = existing.canonization as { status: string; lastCanonizedHash: string | null };
      record = {
        ...existing, ...base, source,
        revisions: [...(existing.revisions ?? []), { contentHash: existing.source.contentHash, revisionId: existing.source.revisionId ?? null, importedAt: existing.source.importedAt, supersededAt: now }],
        canonization: { status: prevCanon.status === 'not-started' ? 'not-started' : 'needs-review', lastCanonizedHash: prevCanon.lastCanonizedHash },
      };
    }

    if (!validate(record)) {
      skip('record-invalid', `Built record fails schema: ${(validate.errors ?? []).map((e) => `${e.instancePath} ${e.message}`).join('; ')}`);
      continue;
    }
    writes.push({ file: path.join(contentDir, `${id}.md`), content: mdContent }, { file: recordFile, content: json(record) });
    results.push({ number: ep.number, id, action, contentHash: ep.contentHash, ...(changed ? { changed } : {}), issues });
  }

  if (!opts.dryRun) for (const w of writes) atomicWrite(w.file, w.content);

  const inDoc = new Set(parsed.episodes.map((e) => episodeId(e.number)));
  const absentFromDocument = existsSync(epDir)
    ? readdirSync(epDir).filter((f) => /^episode-\d{3,}\.json$/.test(f)).map((f) => f.replace(/\.json$/, '')).filter((id) => !inDoc.has(id)).sort()
    : [];
  const all = [...parsed.issues, ...results.flatMap((r) => r.issues)];
  const counts: Record<ImportAction, number> = { created: 0, unchanged: 0, rewritten: 0, repaired: 0, skipped: 0 };
  for (const r of results) counts[r.action]++;
  for (const id of absentFromDocument) all.push({ level: 'warning', code: 'absent-from-document', message: `${id} exists in data/ but is no longer in the document (not deleted)` });

  return {
    documentId: opts.documentId, revisionId, dryRun: opts.dryRun === true, results, missingNumbers: parsed.missingNumbers,
    absentFromDocument, issues: parsed.issues, counts,
    errors: all.filter((i) => i.level === 'error').length, warnings: all.filter((i) => i.level === 'warning').length,
  };
}

export function formatReport(r: ImportReport): string {
  const L: string[] = [];
  L.push(`Episode import report${r.dryRun ? ' (DRY RUN: nothing written)' : ''}`);
  L.push(`Document: ${r.documentId}  revision: ${r.revisionId ?? 'n/a'}`);
  L.push(`created ${r.counts.created} | rewritten ${r.counts.rewritten} | repaired ${r.counts.repaired} | unchanged ${r.counts.unchanged} | skipped ${r.counts.skipped}`);
  for (const e of r.results) {
    const extra = e.changed ? ` [${e.changed.join(', ')}]` : '';
    L.push(`  ${e.id}  ${e.action}${extra}`);
    for (const i of e.issues) L.push(`      ${i.level.toUpperCase()} [${i.code}] ${i.message}`);
  }
  if (r.missingNumbers.length) L.push(`Missing episode numbers: ${r.missingNumbers.join(', ')}`);
  if (r.absentFromDocument.length) L.push(`Present in data/ but absent from document: ${r.absentFromDocument.join(', ')}`);
  for (const i of r.issues) L.push(`DOC ${i.level.toUpperCase()} [${i.code}] ${i.message}`);
  L.push(`Totals: ${r.errors} errors, ${r.warnings} warnings`);
  if (!r.dryRun && (r.counts.created || r.counts.rewritten || r.counts.repaired)) L.push('Next: npm run canon:prepare (regenerate indexes), then follow docs/workflows/CANONIZATION.md.');
  return L.join('\n');
}

export type { ParsedEpisode };
