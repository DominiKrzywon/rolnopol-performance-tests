import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import process from 'node:process';
import { users } from '../tests/smoke/options.ts';
import { checkCounts } from './check-counts.mjs';
import { monitor } from './monitor.mjs';
import { startBaseline, finishBaseline } from './baseline.mjs';
import { revision } from './app.mjs';
import { validateCloud } from './cloud.mjs';

const [command, argument, size, persistence = 'default'] =
  process.argv.slice(2);

const cloud = command === 'cloud';
const volume = command === 'volume';
const writes = command === 'writes';
const breakpoint = command === 'breakpoint';
const soak = command === 'soak';
const mixed = command === 'mixed' || soak;

const usesSoakLimits = soak || breakpoint;
const monitoredWrites = writes || volume || mixed || breakpoint;
const monitored = monitoredWrites || cloud || command === 'monitor';

const reset = command === 'reset';
const transfer = command === 'transfer' || command === 'immediate';
const purchase = command === 'purchase';
const immediate =
  command === 'immediate' || volume || (writes && persistence === 'immediate');

const load = command === 'arrival' || command === 'load';
const report = command === 'arrival' ? 'arrival' : 'browsing';

function monitorProfile() {
  if (breakpoint) return 'breakpoint';
  if (mixed) return 'mixed';
  if (volume) return 'volume';

  return argument ?? 'browsing';
}

const profile = monitorProfile();
const statefulProfile = writes ? size : (argument ?? 'smoke');
const singleArgument = process.argv.length === 4;

if (
  breakpoint &&
  (!singleArgument || !/^(pilot|[3456](-recovery)?)$/.test(argument))
)
  throw new Error('Choose pilot or 3 through 6 with optional -recovery');

if (soak && (!singleArgument || !/^(full-|10m-|30m-)?[bc]$/.test(argument)))
  throw new Error('Choose b or c with optional full-, 10m- or 30m- prefix');

if (
  command === 'mixed' &&
  (!singleArgument || !/^(full-)?[abc]$/.test(argument))
)
  throw new Error('Choose a, b, c, full-a, full-b or full-c');

if (
  volume &&
  (!singleArgument || !['10', '100', '1000', '5000'].includes(argument))
)
  throw new Error('Choose a history size of 10, 100, 1000 or 5000');

if (writes) {
  if (!['transfer', 'purchase'].includes(profile))
    throw new Error('Choose transfer or purchase');

  if (!['small', 'concurrent'].includes(size))
    throw new Error('Choose small or concurrent for monitored writes');

  if (!['default', 'immediate'].includes(persistence))
    throw new Error('Choose default or immediate');
}

if (transfer || purchase) {
  const profiles = ['smoke', 'small', 'concurrent'];
  if (purchase) profiles.push('race');
  if (!profiles.includes(statefulProfile))
    throw new Error('Unsupported stateful profile: ' + statefulProfile);
}

const allowed = ['browsing', 'arrival', 'stress', 'spike', 'capacity'];

if ((cloud || command === 'monitor') && !allowed.includes(profile))
  throw new Error('Unsupported profile: ' + profile);

const project = 'rolnopol-smoke-' + process.pid;
const composeArgs = ['compose', '-p', project];

if (monitored)
  composeArgs.push('-f', 'compose.yaml', '-f', 'compose.export.yaml');
if (monitoredWrites) composeArgs.push('-f', 'compose.writes.yaml');
if (usesSoakLimits) composeArgs.push('-f', 'compose.soak.yaml');

if (volume) {
  process.env.VOLUME_HISTORY = argument;
  composeArgs.push('-f', 'compose.volume.yaml');
}

if (immediate) {
  if (!monitored) composeArgs.push('-f', 'compose.yaml');
  composeArgs.push('-f', 'compose.immediate.yaml');
}

if (cloud) {
  validateCloud();
  composeArgs.push('-f', 'compose.cloud.yaml');
  mkdirSync('results/cloud-stats', { recursive: true });
  writeFileSync('results/cloud-stats/metrics.txt', '\n');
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
  execFileSync('docker', [...composeArgs, ...args], {
    stdio: 'inherit',
    timeout: usesSoakLimits ? (args[0] === 'down' ? 60000 : 180000) : undefined,
  });
}

function countUsers() {
  const output = execFileSync('docker', [
    ...composeArgs,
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

if (load || cloud) mkdirSync('results/load', { recursive: true });
if (reset) mkdirSync('results/smoke/reset', { recursive: true });

const baseline =
  soak && statefulProfile === 'full-c' ? startBaseline(app) : undefined;
let completed = false;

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

    await monitor(
      composeArgs,
      project,
      profile,
      cloud,
      monitoredWrites
        ? {
            profile: statefulProfile,
            immediate,
            ...(usesSoakLimits ? { soak: true } : {}),
          }
        : undefined,
      baseline,
    );
    completed = true;
  } else if (transfer || purchase) {
    const suite = purchase ? 'purchase' : 'transfer';
    const name = `${suite}-${statefulProfile}${immediate ? '-immediate' : ''}`;
    mkdirSync('results/stateful', { recursive: true });
    compose(
      'run',
      '--rm',
      '--no-deps',
      '-v',
      resolve('results/stateful') + ':/results',
      '-e',
      `${suite.toUpperCase()}_PROFILE=${statefulProfile}`,
      '-e',
      `REPORT_NAME=${name}`,
      '-e',
      `K6_WEB_DASHBOARD_EXPORT=/results/${name}.html`,
      'k6',
      'run',
      `/tests/stateful/${suite}.test.ts`,
    );
  } else if (load || reset || command === 'session') {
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
  let down = false;
  try {
    compose('down', ...(cloud ? ['--volumes'] : []));
    down = true;
  } finally {
    if (baseline?.run)
      finishBaseline(
        resolve('results/monitor', baseline.run),
        baseline,
        project,
        completed,
        down,
      );
  }
}
