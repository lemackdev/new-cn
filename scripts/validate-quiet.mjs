// Runs the full validation chain, saves the complete log, prints a short summary.
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const steps = [
  ['canon:prepare', ['run', 'canon:prepare']],
  ['canon:validate', ['run', 'canon:validate']],
  ['typecheck', ['run', 'typecheck']],
  ['test', ['run', 'test']],
];
let log = '';
let failed = false;
for (const [name, args] of steps) {
  const r = spawnSync('npm', args, { encoding: 'utf8', shell: true });
  const ok = r.status === 0;
  log += `\n===== ${name} (${ok ? 'ok' : 'FAILED'}) =====\n${r.stdout}${r.stderr}`;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}`);
  if (!ok) {
    failed = true;
    const tail = `${r.stdout}${r.stderr}`.trim().split('\n').slice(-25).join('\n');
    console.log(tail);
    break;
  }
}
writeFileSync('.validate.log', log);
console.log(failed ? 'validate:quiet FAILED (full log: .validate.log)' : 'validate:quiet OK (full log: .validate.log)');
process.exit(failed ? 1 : 0);
