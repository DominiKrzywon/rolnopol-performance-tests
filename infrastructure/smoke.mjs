import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import process from 'node:process';
import { users } from '../tests/smoke/options.ts';
import { checkCounts } from './check-counts.mjs';

const app = process.env.ROLNOPOL_REPO || '../rolnopol-app/rolnopol';
const revision = '224c68dd6c31d5f1f14308cca7e5352f7fa1a20e';
const build = resolve('results/build');
mkdirSync('results/smoke', { recursive: true });
mkdirSync(build, { recursive: true });
execFileSync(
  'git',
  ['-C', app, 'archive', '--output', resolve(build, 'rolnopol.tar'), revision],
  { stdio: 'inherit' },
);

function compose(...args) {
  execFileSync(
    'docker',
    ['compose', '-p', 'rolnopol-smoke-' + process.pid, ...args],
    { stdio: 'inherit' },
  );
}

function countUsers() {
  const output = execFileSync('docker', [
    'compose',
    '-p',
    'rolnopol-smoke-' + process.pid,
    'exec',
    '-T',
    'rolnopol',
    'node',
    '-e',
    "console.log(require('/app/data/users.json').length)",
  ]);
  const count = Number(output.toString().trim());
  if (!Number.isInteger(count)) throw new Error('Invalid user count');
  return count;
}

const reset = process.argv[2] === 'reset';
const arrival = process.argv[2] === 'arrival';
const load = arrival || process.argv[2] === 'load';
const report = arrival ? 'arrival' : 'browsing';
if (load) mkdirSync('results/load', { recursive: true });
if (reset) mkdirSync('results/smoke/reset', { recursive: true });

try {
  compose('up', '--build', '--wait', '--wait-timeout', '90', 'rolnopol');
  if (load || reset || process.argv[2] === 'session') {
    const before = reset ? countUsers() : undefined;
    compose(
      'run',
      '--rm',
      '--no-deps',
      ...(load ? ['-v', resolve('results/load') + ':/results'] : []),
      ...(reset ? ['-v', resolve('results/smoke/reset') + ':/results'] : []),
      '-e',
      load
        ? `K6_WEB_DASHBOARD_EXPORT=/results/${report}.html`
        : 'K6_WEB_DASHBOARD_EXPORT=/results/session.html',
      'k6',
      'run',
      load ? `/tests/load/${report}.test.ts` : '/tests/smoke/session.test.ts',
    );
    if (reset) {
      const after = countUsers();
      compose('down');
      compose('up', '--no-build', '--wait', '--wait-timeout', '90', 'rolnopol');
      const fresh = countUsers();
      checkCounts(before, after, fresh, users);
    }
  } else {
    compose('run', '--rm', '--no-deps', 'k6');
  }
} finally {
  compose('down');
}
