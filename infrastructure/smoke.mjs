import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import process from 'node:process';
import { users } from '../tests/smoke/options.ts';
import { checkCounts } from './check-counts.mjs';
import { monitor } from './monitor.mjs';
import { revision } from './app.mjs';
import { validateCloud } from './cloud.mjs';

const cloud = process.argv[2] === 'cloud';
const monitored = cloud || process.argv[2] === 'monitor';
const profile = process.argv[3] ?? 'browsing';
const allowed = ['browsing', 'arrival', 'stress', 'spike', 'capacity'];
if (monitored && !allowed.includes(profile))
  throw new Error('Unsupported profile: ' + profile);
const project = 'rolnopol-smoke-' + process.pid;
const composeArgs = ['compose', '-p', project];
if (monitored)
  composeArgs.push('-f', 'compose.yaml', '-f', 'compose.export.yaml');
if (cloud) {
  validateCloud();
  composeArgs.push('-f', 'compose.cloud.yaml');
  mkdirSync('results/cloud-stats', { recursive: true });
  writeFileSync('results/cloud-stats/metrics.txt', '\n');
  mkdirSync('results/load', { recursive: true });
}

const app = process.env.ROLNOPOL_REPO || '../rolnopol-app/rolnopol';
const build = resolve('results/build');
mkdirSync('results/smoke', { recursive: true });
mkdirSync(build, { recursive: true });
if (monitored && profile === 'capacity') {
  const settings = execFileSync(
    'git',
    ['-C', app, 'show', revision + ':data/settings.js'],
    { encoding: 'utf8' },
  );
  const original = '  RATE_LIMIT_MAX_REQUESTS: 100,';
  if (settings.split(original).length !== 2)
    throw new Error('Review the pinned API limit before running capacity');
  writeFileSync(
    'results/capacity-settings.js',
    settings.replace(original, '  RATE_LIMIT_MAX_REQUESTS: 300,'),
  );
  composeArgs.push('-f', 'compose.capacity.yaml');
}
execFileSync(
  'git',
  ['-C', app, 'archive', '--output', resolve(build, 'rolnopol.tar'), revision],
  { stdio: 'inherit' },
);

function compose(...args) {
  execFileSync('docker', [...composeArgs, ...args], { stdio: 'inherit' });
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
const transfer = process.argv[2] === 'transfer';
const transferProfile = process.argv[3] ?? 'smoke';
if (transfer && !['smoke', 'small', 'concurrent'].includes(transferProfile))
  throw new Error('Unsupported transfer profile: ' + transferProfile);
const arrival = process.argv[2] === 'arrival';
const load = arrival || process.argv[2] === 'load';
const report = arrival ? 'arrival' : 'browsing';
if (load) mkdirSync('results/load', { recursive: true });
if (reset) mkdirSync('results/smoke/reset', { recursive: true });

try {
  compose(
    'up',
    '--build',
    '--wait',
    '--wait-timeout',
    '90',
    'rolnopol',
    ...(cloud ? ['stats', 'prometheus'] : []),
  );
  if (monitored) {
    if (profile === 'capacity') {
      compose(
        'exec',
        '-T',
        'rolnopol',
        'node',
        '-e',
        "if (require('./data/settings.js').RATE_LIMIT_MAX_REQUESTS !== 300) process.exit(1)",
      );
    }
    await monitor(composeArgs, project, profile, cloud);
  } else if (transfer) {
    mkdirSync('results/stateful', { recursive: true });
    compose(
      'run',
      '--rm',
      '--no-deps',
      '-v',
      resolve('results/stateful') + ':/results',
      '-e',
      `TRANSFER_PROFILE=${transferProfile}`,
      '-e',
      `K6_WEB_DASHBOARD_EXPORT=/results/transfer-${transferProfile}.html`,
      'k6',
      'run',
      '/tests/stateful/transfer.test.ts',
    );
  } else if (load || reset || process.argv[2] === 'session') {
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
  compose('down', ...(cloud ? ['--volumes'] : []));
}
