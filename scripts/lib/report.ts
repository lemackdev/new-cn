import type { Issue } from './repo.js';

export function printIssues(issues: Issue[], out: (s: string) => void = console.log): void {
  for (const i of issues) {
    out(`${i.level === 'error' ? 'ERROR' : 'WARN '} [${i.code}] ${i.file ? i.file + ': ' : ''}${i.message}`);
  }
}
