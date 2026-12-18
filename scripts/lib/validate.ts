import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import type { ValidateFunction } from 'ajv';
import { Ajv2020 } from 'ajv/dist/2020.js';
import { checkIndexes } from './indexes.js';
import { isRealDate, normalizeWeekday, sortKey, weekdayKey } from './dates.js';
import { loadRecords, REPO_ROOT, sha256, valuesAt, type CanonRecord, type Issue } from './repo.js';

const require = createRequire(import.meta.url);
const addFormats = require('ajv-formats') as (ajv: Ajv2020) => Ajv2020;

export interface ValidateOptions {
  root?: string;
  schemasDir?: string;
  checkIndex?: boolean;
}

export interface ValidateResult {
  issues: Issue[];
  records: CanonRecord[];
  errors: number;
  warnings: number;
}

const INNER_KINDS = new Set(['animated-series', 'animated-character', 'animated-episode', 'animated-location', 'season']);
const DATE_KEY = /(^|[a-z])(Date|date)$|^(from|to|start|end|createdAt)$/;
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const NO_SOURCE_NEEDED = new Set(['episode', 'animated-episode', 'source']);

export function buildAjv(schemasDir: string): Ajv2020 {
  const ajv = new Ajv2020({ allErrors: true, strict: true, allowUnionTypes: true });
  addFormats(ajv);
  for (const f of readdirSync(schemasDir).filter((n) => n.endsWith('.schema.json')).sort()) {
    ajv.addSchema(JSON.parse(readFileSync(path.join(schemasDir, f), 'utf8')));
  }
  return ajv;
}

const seriesOf = (r: CanonRecord): string | null =>
  r.kind === 'animated-series' ? (r.data.id as string) : ((r.data.animatedSeriesId as string | null | undefined) ?? null);

function* walkDates(value: unknown, key = '', trail = ''): Generator<[string, string]> {
  if (typeof value === 'string') {
    if (ISO.test(value) && DATE_KEY.test(key)) yield [trail, value];
  } else if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) yield* walkDates(value[i], key, `${trail}[${i}]`);
  } else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) yield* walkDates(v, k, trail ? `${trail}.${k}` : k);
  }
}

export function validateRepo(opts: ValidateOptions = {}): ValidateResult {
  const root = opts.root ?? REPO_ROOT;
  const schemasDir = opts.schemasDir ?? path.join(REPO_ROOT, 'schemas');
  const issues: Issue[] = [];
  const err = (code: string, message: string, file?: string) => issues.push({ level: 'error', code, message, ...(file ? { file } : {}) });
  const warn = (code: string, message: string, file?: string) => issues.push({ level: 'warning', code, message, ...(file ? { file } : {}) });

  const loaded = loadRecords(root);
  const records = loaded.records;
  issues.push(...loaded.issues);

  // 1. Schema compliance
  const ajv = buildAjv(schemasDir);
  const validators = new Map<string, ValidateFunction>();
  for (const r of records) {
    let v = validators.get(r.kind);
    if (!v) {
      v = ajv.getSchema(`https://fora-do-quadro.local/schemas/${r.def.schema}.schema.json`);
      if (!v) throw new Error(`Schema not found for kind ${r.kind}`);
      validators.set(r.kind, v);
    }
    if (!v(r.data)) {
      for (const e of v.errors ?? []) err('schema', `${e.instancePath || '/'} ${e.message ?? 'invalid'}${e.params && 'additionalProperty' in e.params ? ` (${String(e.params.additionalProperty)})` : ''}`, r.file);
    }
  }
  const schemaOk = (r: CanonRecord) => !issues.some((i) => i.level === 'error' && i.file === r.file && (i.code === 'schema' || i.code === 'json-parse'));

  // 2. Unique ids, file name = id, series-scoped ids
  const byId = new Map<string, CanonRecord>();
  for (const r of records) {
    const id = r.data.id;
    if (typeof id !== 'string') continue;
    const prev = byId.get(id);
    if (prev) err('duplicate-id', `Duplicate id "${id}" (also in ${prev.file})`, r.file);
    else byId.set(id, r);
    if (path.basename(r.file, '.json') !== id) err('filename-id', `File name must equal id "${id}"`, r.file);
    if (r.def.seriesScoped && typeof r.data.slug === 'string' && typeof r.data.animatedSeriesId === 'string' && id !== `${r.data.animatedSeriesId}-${r.data.slug}`) {
      err('scoped-id', `id must equal "<animatedSeriesId>-<slug>" = "${r.data.animatedSeriesId}-${r.data.slug}"`, r.file);
    }
  }

  // 3. Referential integrity + universe boundaries
  for (const r of records) {
    for (const rule of r.def.refs) {
      for (const val of valuesAt(r.data, rule.path)) {
        if (typeof val !== 'string') continue;
        const target = byId.get(val);
        if (!target) { err('missing-ref', `${rule.path} -> "${val}" does not exist`, r.file); continue; }
        if (!rule.targets.includes('*') && !rule.targets.includes(target.kind)) {
          err('wrong-kind-ref', `${rule.path} -> "${val}" is a ${target.kind}; allowed: ${rule.targets.join(', ')}`, r.file);
          continue;
        }
        if (rule.sameSeries && seriesOf(r) !== seriesOf(target)) {
          err('universe-boundary', `${rule.path} -> "${val}" belongs to series "${seriesOf(target)}", record is in "${seriesOf(r)}"`, r.file);
        }
      }
    }
  }

  // 4. Provenance and canon status
  for (const r of records) {
    const d = r.data;
    const sources = (d.sources ?? []) as Array<{ ref: string }>;
    if (d.canonStatus === 'APPROVED' && !NO_SOURCE_NEEDED.has(r.kind) && sources.length === 0) {
      err('no-provenance', 'APPROVED record needs at least one source reference', r.file);
    }
    if (d.canonStatus === 'APPROVED') {
      for (const s of sources) {
        const t = byId.get(s.ref);
        if (t && t.data.canonStatus !== 'APPROVED') err('canon-source-status', `APPROVED record cites "${s.ref}" whose status is ${t.data.canonStatus}`, r.file);
      }
    }
    if (d.canonStatus === 'RETCONNED' && !(Array.isArray(d.retconIds) && d.retconIds.length > 0)) {
      err('retcon-missing', 'RETCONNED record must reference at least one retcon record (retconIds)', r.file);
    }
    for (const [p, date] of walkDates(d)) if (!isRealDate(date)) err('invalid-date', `${p} = ${date} is not a real calendar date`, r.file);
    if (r.kind === 'episode' && String(d.source?.documentId ?? '').startsWith('synthetic-')) {
      err('synthetic-in-canon', 'Synthetic fixture data must never live in data/', r.file);
    }
  }

  // 5. Episodes
  const episodes = records.filter((r) => r.kind === 'episode' && schemaOk(r));
  const byNumber = new Map<number, CanonRecord>();
  for (const r of episodes) {
    const d = r.data;
    const n = d.episodeNumber as number;
    const expected = `episode-${String(n).padStart(3, '0')}`;
    if (d.id !== expected) err('episode-id', `id must be "${expected}" for episodeNumber ${n}`, r.file);
    const prev = byNumber.get(n);
    if (prev) err('duplicate-episode-number', `episodeNumber ${n} also used by ${prev.file}`, r.file);
    else byNumber.set(n, r);
    if (typeof d.fictionalDate === 'string' && ISO.test(d.fictionalDate)) {
      const expectedDay = weekdayKey(d.fictionalDate);
      if (typeof d.weekday === 'string') {
        const given = normalizeWeekday(d.weekday);
        if (!given) err('weekday-unknown', `Unrecognized weekday "${d.weekday}"`, r.file);
        else if (expectedDay && given !== expectedDay) err('weekday-mismatch', `${d.fictionalDate} is not "${d.weekday}"`, r.file);
      }
    }
    const content = d.content as { path: string; sha256: string };
    if (content.path !== `data/episodes/content/${d.id}.md`) err('content-path', `content.path must be data/episodes/content/${d.id}.md`, r.file);
    const full = path.join(root, content.path);
    if (!existsSync(full)) err('content-missing', `Content file ${content.path} not found`, r.file);
    else if (sha256(readFileSync(full)) !== content.sha256) err('content-hash', `Content file ${content.path} does not match content.sha256`, r.file);
    const c = d.canonization as { status: string; lastCanonizedHash: string | null };
    if (c.status === 'complete' && c.lastCanonizedHash !== d.source.contentHash) {
      err('canonization-stale', 'canonization is "complete" but lastCanonizedHash differs from source.contentHash (rewrite not re-canonized)', r.file);
    }
    for (const ref of [...((d.revisions ?? []) as Array<{ contentHash: string }>)]) {
      if (ref.contentHash === d.source.contentHash) err('revision-duplicate', 'revisions[] contains the current contentHash', r.file);
    }
  }
  const ordered = [...byNumber.keys()].sort((a, b) => a - b);
  const max = ordered.length ? (ordered[ordered.length - 1] as number) : 0;
  for (let n = 1; n <= max; n++) if (!byNumber.has(n)) warn('missing-episode', `episodeNumber ${n} is missing (gap before ${max})`);
  let prevLinear: { n: number; key: string } | null = null;
  for (const n of ordered) {
    const d = (byNumber.get(n) as CanonRecord).data;
    if (d.nonLinear === true) continue;
    const key = sortKey(d.fictionalDate, d.startTime);
    if (!key) continue;
    if (prevLinear && key < prevLinear.key) {
      err('episode-chronology', `episode ${n} (${key}) precedes episode ${prevLinear.n} (${prevLinear.key}); set nonLinear:true if intentional`, (byNumber.get(n) as CanonRecord).file);
    }
    prevLinear = { n, key };
  }

  // 6. Timeline
  const events = records.filter((r) => r.kind === 'timeline-event' && schemaOk(r));
  for (const r of events) {
    const d = r.data;
    if (d.layer === 'inner' && !d.animatedSeriesId) err('universe-boundary', 'inner-layer event requires animatedSeriesId', r.file);
    if (d.layer === 'outer' && d.animatedSeriesId) err('universe-boundary', 'outer-layer event must not set animatedSeriesId', r.file);
    const me = sortKey(d.fictionalDate, d.startTime);
    for (const [field, dir] of [['after', 1], ['before', -1]] as const) {
      for (const otherId of (d[field] ?? []) as string[]) {
        const other = byId.get(otherId);
        if (!other || other.kind !== 'timeline-event') continue;
        if (other.data.layer !== d.layer || (other.data.animatedSeriesId ?? null) !== (d.animatedSeriesId ?? null)) {
          err('universe-boundary', `${field} -> "${otherId}" is in a different timeline layer/series`, r.file);
          continue;
        }
        const ok = sortKey(other.data.fictionalDate, other.data.startTime);
        if (me && ok && (dir === 1 ? me < ok : me > ok)) err('timeline-order', `Event must be ${field} "${otherId}" but dates say otherwise (${me} vs ${ok})`, r.file);
      }
    }
  }

  // 7. Production lifecycle, seasons, animated episodes, series dates
  for (const r of records.filter(schemaOk)) {
    const d = r.data;
    if (r.kind === 'production-project') {
      const ms = (d.milestones ?? []) as Array<{ stage: string; date: string }>;
      for (let i = 1; i < ms.length; i++) {
        if ((ms[i] as { date: string }).date < (ms[i - 1] as { date: string }).date) err('milestone-order', `milestones[${i}] is dated before milestones[${i - 1}]`, r.file);
      }
      const last = ms[ms.length - 1];
      if (last && last.stage !== d.currentStage) err('stage-mismatch', `currentStage "${d.currentStage}" differs from latest milestone stage "${last.stage}"`, r.file);
      if (d.scope === 'season' && !d.seasonId) warn('project-season', 'scope "season" without seasonId', r.file);
    }
    if (r.kind === 'animated-series' && ISO.test(d.announcementDate ?? '') && ISO.test(d.premiereDate ?? '') && d.premiereDate < d.announcementDate) {
      err('series-dates', 'premiereDate precedes announcementDate', r.file);
    }
    if (r.kind === 'animated-episode') {
      const p = d.productionDates;
      if (p && ISO.test(p.start ?? '') && ISO.test(p.end ?? '') && p.end < p.start) err('production-dates', 'productionDates.end precedes start', r.file);
    }
  }
  const seen = new Map<string, string>();
  for (const r of records.filter(schemaOk)) {
    let key: string | null = null;
    if (r.kind === 'season') key = `season:${r.data.animatedSeriesId}:${r.data.seasonNumber}`;
    if (r.kind === 'animated-episode' && r.data.seasonId && r.data.episodeNumber) key = `ep:${r.data.seasonId}:${r.data.episodeNumber}`;
    if (!key) continue;
    const prev = seen.get(key);
    if (prev) err('duplicate-number', `Same number as ${prev}`, r.file);
    else seen.set(key, r.file);
  }

  // 8. Relationships
  for (const r of records.filter((x) => x.kind === 'relationship' && schemaOk(x))) {
    const parts = (r.data.participantIds as string[]).map((id) => byId.get(id)).filter((x): x is CanonRecord => !!x);
    const inner = parts.filter((p) => p.kind === 'animated-character');
    if (inner.length > 0 && inner.length !== parts.length) err('universe-boundary', 'Relationship mixes animated and outer-universe participants', r.file);
    if (inner.length > 0) {
      const series = new Set(inner.map(seriesOf));
      if (series.size > 1) err('universe-boundary', 'Animated relationship spans multiple series', r.file);
      else if (r.data.animatedSeriesId !== [...series][0]) err('universe-boundary', 'animatedSeriesId must equal the participants\' series', r.file);
    } else if (r.data.animatedSeriesId) err('universe-boundary', 'Outer-universe relationship must not set animatedSeriesId', r.file);
  }

  // 9. Visual assets
  const assetPaths = new Map<string, string>();
  for (const r of records.filter((x) => x.kind === 'visual-asset' && schemaOk(x))) {
    const d = r.data;
    const p = d.path as string;
    if (!d.archive && !isRealDate(d.createdAt)) err('asset-date', 'Visual assets outside the archive require a date', r.file);
    if (d.archive) {
      if (d.version > 1 && !d.supersedes) err('archive-history', 'Link the previous version with supersedes', r.file);
      if (!d.animatedSeriesId || !d.sha256) err('archive-metadata', 'Archive files require a series and SHA-256', r.file);
      if (isRealDate(d.createdAt) && d.createdAt < '2027-01-01') err('archive-date', 'Production predates the outer universe', r.file);
      const statuses: Record<string, string[]> = {
        approved: ['Approved'], experimental: ['Exploration'], draft: ['Work in Progress', 'Under Review'],
        rejected: ['Rejected'], retired: ['Archived'],
      };
      if (!statuses[d.approvalStatus]?.includes(d.archive.status) ||
          (d.archive.status === 'Approved' && d.canonStatus !== 'APPROVED')) {
        err('archive-status', 'Archive status conflicts with approval', r.file);
      }
      if (/reference-photos/i.test(p)) err('asset-private', 'Reference photos cannot be archived', r.file);
      const previous = byId.get(d.supersedes)?.data;
      if (previous && (previous.animatedSeriesId !== d.animatedSeriesId ||
          (isRealDate(d.createdAt) && isRealDate(previous.createdAt) && previous.createdAt > d.createdAt))) {
        err('archive-history', 'Invalid series or creation order for revision', r.file);
      }
    }
    if (/private/i.test(p) || p.includes('..')) err('asset-private', 'Asset path must not be private or traverse directories', r.file);
    const full = path.join(root, p);
    if (!existsSync(full)) err('asset-missing', `Asset file ${p} not found`, r.file);
    else if (d.sha256 && sha256(readFileSync(full)) !== d.sha256) err('asset-hash', `Asset ${p} changed on disk (sha256 mismatch). Record a new version instead of overwriting.`, r.file);
    const dup = assetPaths.get(p);
    if (dup) err('asset-duplicate-path', `Path also used by ${dup}`, r.file);
    else assetPaths.set(p, r.file);
    if (d.animatedSeriesId && !p.startsWith(`assets/animated-series/${d.animatedSeriesId}/`) && !p.startsWith('archive/retired-assets/')) {
      err('asset-path', `Animated asset must live under assets/animated-series/${d.animatedSeriesId}/`, r.file);
    }
    for (const ref of d.entityRefs as string[]) {
      const t = byId.get(ref);
      if (t && INNER_KINDS.has(t.kind) && seriesOf(t) !== (d.animatedSeriesId ?? null)) {
        err('universe-boundary', `entityRefs "${ref}" is in series "${seriesOf(t)}" but asset animatedSeriesId is "${d.animatedSeriesId ?? null}"`, r.file);
      }
    }
    if (d.supersedes) {
      const old = byId.get(d.supersedes);
      if (old && old.data.approvalStatus === 'approved') err('asset-overwrite', `Supersedes approved asset "${d.supersedes}", which must be marked retired`, r.file);
      if (old && !(old.data.version < d.version)) err('asset-version', 'version must be greater than the superseded asset', r.file);
    }
  }
  for (const r of records.filter((x) => x.kind === 'animated-character' && schemaOk(x))) {
    const hair = byId.get(r.data.hairReferenceId);
    if (hair && (!hair.data.entityRefs?.includes(r.data.id) || hair.data.archive?.medium !== 'image')) {
      err('hair-reference', 'Hair reference must be an archive image featuring this character', r.file);
    }
    for (const a of (r.data.approvedModelSheetIds ?? []) as string[]) {
      const t = byId.get(a);
      if (t && t.data.approvalStatus !== 'approved') err('asset-not-approved', `approvedModelSheetIds -> "${a}" is ${t.data.approvalStatus}`, r.file);
    }
  }

  // 10. Generated indexes
  if (opts.checkIndex !== false && issues.every((i) => i.level !== 'error' || i.code === 'index-stale' || i.code === 'index-missing')) {
    issues.push(...checkIndexes(root, records));
  }

  return {
    issues, records,
    errors: issues.filter((i) => i.level === 'error').length,
    warnings: issues.filter((i) => i.level === 'warning').length,
  };
}

