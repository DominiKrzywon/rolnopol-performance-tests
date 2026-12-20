import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import process from 'node:process';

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

try {
  compose('up', '--build', '--wait', '--wait-timeout', '90', 'rolnopol');
  compose('run', '--rm', '--no-deps', 'k6');
} finally {
  compose('down');
}
