import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { KINDS, type KindDef } from './kinds.js';

export const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

export interface Issue {
  level: 'error' | 'warning';
  code: string;
  message: string;
  file?: string;
}

export interface CanonRecord {
  kind: string;
  def: KindDef;
  /** Repo-relative path, forward slashes. */
  file: string;
  /** sha256 of the raw file bytes. */
  fileHash: string;
  data: Record<string, any>;
}

export const sha256 = (input: string | Buffer): string => createHash('sha256').update(input).digest('hex');

export const posix = (p: string): string => p.split(path.sep).join('/');

function walkJson(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  for (const name of readdirSync(dir).sort()) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) out.push(...walkJson(full));
    else if (name.endsWith('.json')) out.push(full);
  }
  return out;
}

/** Loads every canonical JSON record under data/. Works when directories are empty or missing. */
export function loadRecords(root: string): { records: CanonRecord[]; issues: Issue[] } {
  const records: CanonRecord[] = [];
  const issues: Issue[] = [];
  for (const def of KINDS) {
    for (const full of walkJson(path.join(root, 'data', def.dir))) {
      const rel = posix(path.relative(root, full));
      const raw = readFileSync(full);
      try {
        const data = JSON.parse(raw.toString('utf8'));
        if (data === null || typeof data !== 'object' || Array.isArray(data)) throw new Error('top level must be an object');
        records.push({ kind: def.kind, def, file: rel, fileHash: sha256(raw), data });
      } catch (e) {
        issues.push({ level: 'error', code: 'json-parse', message: `Invalid JSON: ${(e as Error).message}`, file: rel });
      }
    }
  }
  return { records, issues };
}

/** Collects values at a ref path ("a.b", "items[]", "items[].x"). */
export function valuesAt(obj: unknown, refPath: string): unknown[] {
  let current: unknown[] = [obj];
  for (const part of refPath.split('.')) {
    const isArr = part.endsWith('[]');
    const key = isArr ? part.slice(0, -2) : part;
    const next: unknown[] = [];
    for (const c of current) {
      if (c === null || typeof c !== 'object') continue;
      const v = (c as Record<string, unknown>)[key];
      if (v === undefined || v === null) continue;
      if (isArr) {
        if (Array.isArray(v)) next.push(...v);
      } else next.push(v);
    }
    current = next;
  }
  return current;
}
