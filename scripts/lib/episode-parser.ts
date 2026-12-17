import { sha256 } from './repo.js';
import { MONTHS_PT, isRealDate, normalizeWeekday, stripAccents, weekdayKey } from './dates.js';

/* ---- Minimal Google Docs API (documents.get) types: only what we read ---- */
export interface GdTextRun {
  content?: string;
  textStyle?: { bold?: boolean; italic?: boolean };
}
export interface GdElement {
  textRun?: GdTextRun;
  [k: string]: unknown;
}
export interface GdParagraph {
  paragraphStyle?: { namedStyleType?: string };
  bullet?: unknown;
  elements?: GdElement[];
}
export interface GdStructuralElement {
  paragraph?: GdParagraph;
  table?: unknown;
  [k: string]: unknown;
}
export interface GoogleDoc {
  documentId?: string;
  revisionId?: string;
  title?: string;
  body?: { content?: GdStructuralElement[] };
}

export interface ParseIssue {
  level: 'error' | 'warning';
  code: string;
  message: string;
  episodeNumber?: number;
}

export interface ParsedEpisode {
  number: number;
  title: string;
  /** Position of the heading among all headings (0-based). */
  order: number;
  dateLineText: string | null;
  locationText: string | null;
  fictionalDate: string | null;
  weekday: string | null;
  startTime: string | null;
  bodyMarkdown: string;
  wordCount: number;
  contentHash: string;
  valid: boolean;
  issues: ParseIssue[];
}

export interface ParseResult {
  episodes: ParsedEpisode[];
  issues: ParseIssue[];
  /** Episode numbers absent between the lowest and highest number found. */
  missingNumbers: number[];
}

const HEADING = /^\s*Epis[óo]dio\s+(\d+)\s*[:：]\s*(.+?)\s*$/i;
const TIME = /^(?:às\s+)?(\d{1,2})\s*(?:h|:)\s*(\d{2})?\s*(?:min)?$/i;

/* ---------------- text rendering ---------------- */

const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/\*/g, '\\*');

function renderParagraph(p: GdParagraph, onWarn: (code: string, msg: string) => void): string {
  type Run = { text: string; bold: boolean; italic: boolean };
  const runs: Run[] = [];
  for (const el of p.elements ?? []) {
    if (!el.textRun) {
      if (Object.keys(el).some((k) => k !== 'startIndex' && k !== 'endIndex')) onWarn('non-text-element', 'Non-text element (image, footnote, ...) ignored');
      continue;
    }
    const text = (el.textRun.content ?? '').replace(/\u000b/g, '\n');
    const bold = el.textRun.textStyle?.bold === true;
    const italic = el.textRun.textStyle?.italic === true;
    const last = runs[runs.length - 1];
    if (last && last.bold === bold && last.italic === italic) last.text += text;
    else runs.push({ text, bold, italic });
  }
  let out = '';
  for (const r of runs) {
    const text = r.text.replace(/\n+$/, '');
    if (!text) continue;
    const lead = /^\s*/.exec(text)?.[0] ?? '';
    const trail = /\s*$/.exec(text)?.[0] ?? '';
    const core = text.slice(lead.length, text.length - trail.length);
    if (!core) { out += text; continue; }
    const mark = r.bold && r.italic ? '***' : r.bold ? '**' : r.italic ? '*' : '';
    out += `${lead}${mark}${esc(core).replace(/\n/g, `${mark}\n${mark}`)}${mark}${trail}`;
  }
  return out.replace(/\n/g, '  \n');
}

/* ---------------- header parsing ---------------- */

export interface DateLine {
  date: string;
  weekday: string | null;
  time: string | null;
}

export function parseDateLine(text: string): { value?: DateLine; error?: string } {
  const parts = text.replace(/\.\s*$/, '').split(',').map((s) => s.trim()).filter(Boolean);
  const m = /^(\d{1,2})\s*º?\s+de\s+(\S+)\s+de\s+(\d{4})$/i.exec(parts[0] ?? '');
  if (!m) return { error: `Cannot parse date "${parts[0] ?? text}" (expected "15 de março de 2027")` };
  const month = MONTHS_PT.findIndex((x) => stripAccents(x) === stripAccents((m[2] as string).toLowerCase()));
  if (month < 0) return { error: `Unknown month "${m[2]}"` };
  const date = `${m[3]}-${String(month + 1).padStart(2, '0')}-${String(Number(m[1])).padStart(2, '0')}`;
  if (!isRealDate(date)) return { error: `${text} is not a real calendar date` };
  let weekday: string | null = null;
  let time: string | null = null;
  for (const part of parts.slice(1)) {
    const wd = normalizeWeekday(part);
    const tm = TIME.exec(part);
    if (wd && weekday === null) weekday = part;
    else if (tm && time === null) {
      const h = Number(tm[1]);
      const min = Number(tm[2] ?? '0');
      if (h > 23 || min > 59) return { error: `Invalid time "${part}"` };
      time = `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
    } else return { error: `Unrecognized segment "${part}" in date line` };
  }
  if (weekday) {
    const given = normalizeWeekday(weekday);
    const expected = weekdayKey(date);
    if (given !== expected) return { error: `Weekday "${weekday}" does not match ${date}` };
  }
  return { value: { date, weekday, time } };
}

const normalizeForHash = (s: string) => s.normalize('NFC').replace(/\r\n?/g, '\n').split('\n').map((l) => l.replace(/\s+$/, '')).join('\n').trim();

export function episodeHash(title: string, dateLine: string | null, location: string | null, body: string): string {
  return sha256(normalizeForHash(`${title}\n${dateLine ?? ''}\n${location ?? ''}\n\n${body}`));
}

/* ---------------- main parser ---------------- */

interface Draft {
  number: number;
  title: string;
  order: number;
  header: string[];
  body: string[]; // paragraphs, '' never stored
  issues: ParseIssue[];
}

export function parseGoogleDoc(doc: GoogleDoc): ParseResult {
  const issues: ParseIssue[] = [];
  const drafts: Draft[] = [];
  let current: Draft | null = null;
  let headingCount = 0;
  let preambleWarned = false;

  for (const el of doc.body?.content ?? []) {
    if (el.table) { current?.issues.push({ level: 'warning', code: 'table-ignored', message: 'Table ignored' }); continue; }
    const p = el.paragraph;
    if (!p) continue;
    const style = p.paragraphStyle?.namedStyleType ?? 'NORMAL_TEXT';
    const warnIn = (code: string, message: string) => (current ? current.issues : issues).push({ level: 'warning', code, message, ...(current ? { episodeNumber: current.number } : {}) });
    const text = renderParagraph(p, warnIn);
    const plain = text.trim();

    if (style === 'HEADING_1') {
      const order = headingCount++;
      const m = HEADING.exec(plain.replace(/\\\*/g, '*').replace(/^\*+|\*+$/g, ''));
      if (!m) {
        issues.push({ level: 'error', code: 'unrecognized-heading', message: `Heading 1 "${plain}" does not match "Episódio NNN: Título"; its content was not imported` });
        current = null;
        continue;
      }
      current = { number: Number(m[1]), title: (m[2] as string).trim(), order, header: [], body: [], issues: [] };
      drafts.push(current);
      continue;
    }
    if (!plain) continue;
    if (!current) {
      if (!preambleWarned) { issues.push({ level: 'warning', code: 'preamble-ignored', message: 'Text before the first episode heading (or after an unrecognized heading) was ignored' }); preambleWarned = true; }
      continue;
    }
    if (current.header.length < 2 && style === 'NORMAL_TEXT' && !p.bullet) current.header.push(plain);
    else {
      const prefix = p.bullet ? '- ' : /^HEADING_([2-6])$/.test(style) ? `${'#'.repeat(Number(style.slice(-1)))} ` : '';
      current.body.push(`${prefix}${text.trimEnd()}`);
    }
  }

  const counts = new Map<number, number>();
  for (const d of drafts) counts.set(d.number, (counts.get(d.number) ?? 0) + 1);

  const episodes: ParsedEpisode[] = drafts.map((d) => {
    const eIssues = [...d.issues];
    const err = (code: string, message: string) => eIssues.push({ level: 'error', code, message, episodeNumber: d.number });
    const warn = (code: string, message: string) => eIssues.push({ level: 'warning', code, message, episodeNumber: d.number });
    if ((counts.get(d.number) ?? 0) > 1) err('duplicate-episode-number', `Episode number ${d.number} appears ${counts.get(d.number)} times in the document`);
    if (d.number < 1) err('invalid-number', 'Episode number must be >= 1');

    const dateLineText = d.header[0] ?? null;
    const locationText = d.header[1]?.replace(/\.\s*$/, '').trim() || null;
    let fictionalDate: string | null = null;
    let weekday: string | null = null;
    let startTime: string | null = null;
    if (!dateLineText) err('dateline-missing', 'Missing date/time paragraph after the heading');
    else {
      const r = parseDateLine(dateLineText);
      if (r.error) err('dateline-invalid', r.error);
      else if (r.value) {
        ({ date: fictionalDate, weekday, time: startTime } = r.value);
        if (!startTime) warn('time-missing', 'No start time in the date line');
      }
    }
    if (dateLineText && !locationText) err('location-missing', 'Missing location paragraph after the date line');
    const bodyMarkdown = d.body.join('\n\n');
    if (!bodyMarkdown) warn('empty-body', 'Episode has no narrative content');

    return {
      number: d.number, title: d.title, order: d.order, dateLineText, locationText, fictionalDate, weekday, startTime,
      bodyMarkdown, wordCount: bodyMarkdown.split(/\s+/).filter(Boolean).length,
      contentHash: episodeHash(d.title, dateLineText, locationText, bodyMarkdown),
      valid: !eIssues.some((i) => i.level === 'error'), issues: eIssues,
    };
  });

  const numbers = episodes.map((e) => e.number).filter((n) => n >= 1);
  const missingNumbers: number[] = [];
  if (numbers.length) {
    const have = new Set(numbers);
    for (let n = Math.min(...numbers); n <= Math.max(...numbers); n++) if (!have.has(n)) missingNumbers.push(n);
  }
  for (const n of missingNumbers) issues.push({ level: 'warning', code: 'missing-episode', message: `Episode ${n} is missing between lowest and highest number in the document`, episodeNumber: n });
  const seq = [...episodes].sort((a, b) => a.order - b.order).map((e) => e.number);
  for (let i = 1; i < seq.length; i++) {
    if ((seq[i] as number) < (seq[i - 1] as number)) { issues.push({ level: 'warning', code: 'out-of-order', message: `Episode ${seq[i]} appears after episode ${seq[i - 1]}`, episodeNumber: seq[i] as number }); }
  }
  return { episodes, issues, missingNumbers };
}
