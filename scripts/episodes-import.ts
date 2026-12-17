import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { REPO_ROOT } from './lib/repo.js';
import type { GoogleDoc } from './lib/episode-parser.js';
import { AuthUnavailableError, fetchDocument } from './lib/google-docs.js';
import { formatReport, importEpisodes } from './lib/import-episodes.js';

const { values } = parseArgs({
  options: {
    'dry-run': { type: 'boolean', default: false },
    fixture: { type: 'string' },
    root: { type: 'string' },
    'document-id': { type: 'string' },
    report: { type: 'string' },
    json: { type: 'boolean', default: false },
  },
});

const root = path.resolve(values.root ?? REPO_ROOT);
let dryRun = values['dry-run'] === true;

async function main(): Promise<number> {
  let doc: GoogleDoc;
  let documentId: string;
  if (values.fixture) {
    // Synthetic fixtures must never reach canonical data/: require a scratch root or a dry run.
    if (root === REPO_ROOT && !dryRun) {
      console.error('Refusing to import a fixture into the real repository. Use --dry-run or --root <scratch dir>.');
      return 2;
    }
    doc = JSON.parse(readFileSync(values.fixture, 'utf8')) as GoogleDoc;
    documentId = 'synthetic-fixture-document';
  } else {
    documentId = values['document-id'] ?? process.env.GOOGLE_DOCS_EPISODES_DOCUMENT_ID ?? '';
    if (!documentId) {
      console.error('Set GOOGLE_DOCS_EPISODES_DOCUMENT_ID (or pass --document-id). See .env.example.');
      return 2;
    }
    try {
      doc = await fetchDocument(documentId, process.env);
    } catch (e) {
      // Fetch failures write nothing: existing data is untouched.
      console.error(`${e instanceof AuthUnavailableError ? 'Auth unavailable' : 'Fetch failed'}: ${(e as Error).message}`);
      console.error('No files were changed.');
      return 2;
    }
  }

  const report = importEpisodes({ root, documentId, doc, dryRun });
  console.log(values.json ? JSON.stringify(report, null, 2) : formatReport(report));
  if (values.report) {
    mkdirSync(path.dirname(path.resolve(values.report)), { recursive: true });
    writeFileSync(values.report, JSON.stringify(report, null, 2) + '\n');
  }
  return report.errors > 0 ? 1 : 0;
}

process.exit(await main());
