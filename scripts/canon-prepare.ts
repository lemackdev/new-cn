import { validateRepo } from './lib/validate.js';
import { writeIndexes } from './lib/indexes.js';
import { printIssues } from './lib/report.js';
import { REPO_ROOT } from './lib/repo.js';

// Derived data is only regenerated from records that pass validation (index freshness is checked by canon:validate).
const result = validateRepo({ checkIndex: false });
printIssues(result.issues.filter((i) => i.level === 'error'));
if (result.errors > 0) {
  console.error(`canon:prepare: ${result.errors} validation errors; indexes NOT regenerated.`);
  process.exit(1);
}
const files = writeIndexes(REPO_ROOT, result.records);
console.log(`canon:prepare: ${result.records.length} records indexed -> index/{${files.join(', ')}}`);
