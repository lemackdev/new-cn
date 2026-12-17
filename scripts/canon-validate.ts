import { validateRepo } from './lib/validate.js';
import { printIssues } from './lib/report.js';

const result = validateRepo();
printIssues(result.issues);
console.log(`canon:validate: ${result.records.length} records, ${result.errors} errors, ${result.warnings} warnings`);
process.exit(result.errors > 0 ? 1 : 0);
