import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { cpus, platform, release, totalmem } from 'node:os';
import { resolve } from 'node:path';
import process from 'node:process';
import { isDeepStrictEqual } from 'node:util';
import { revision } from './app.mjs';
import { mixedSchedule } from '../tests/mixed/profiles.ts';

const command = (tool, ...args) =>
  execFileSync(tool, args, { encoding: 'utf8', timeout: 10000 }).trim();
const git = (...args) => command('git', ...args);
const docker = (...args) => command('docker', ...args);
const read = (dir, name) =>
  JSON.parse(readFileSync(resolve(dir, name), 'utf8'));

function fingerprint(...paths) {
  const hash = createHash('sha256');

  for (const path of paths) hash.update(path).update(readFileSync(path));

  return hash.digest('hex');
}

function supportCounts(vus, purchases) {
  // Four financial participants log in and check balances before and after the run.
  const participants = 4;
  const replacementLogins = 2;

  return {
    register: vus + participants,
    login: vus + 2 * participants + replacementLogins,
    financialAccount: 2 * participants,
    fundAccount: 2,
    createField: purchases,
    createOffer: purchases,
    fields: 2,
  };
}

export function referencePlan() {
  const { cycles, seconds } = mixedSchedule('full-c');
  const planned = Object.fromEntries(
    Object.entries({
      profile: 50,
      offers: 20,
      account: 15,
      history: 8,
      extraTransferSlot: 5,
      extraPurchaseSlot: 2,
    }).map(([name, n]) => [name, n * cycles]),
  );
  const business = Object.values(planned).reduce((a, b) => a + b, 0);
  const vus = 10;
  const support = supportCounts(vus, planned.extraPurchaseSlot);
  const requests = business + Object.values(support).reduce((a, b) => a + b, 0);

  return {
    profile: 'full-c',
    seconds,
    vus,
    planned,
    requests,
    iterations: business + vus,
    checks: requests * 2 + support.financialAccount,
  };
}

export function startBaseline(app) {
  const info = JSON.parse(docker('info', '--format', '{{json .}}'));
  const order = Number(process.env.BASELINE_ORDER ?? 1);
  const session = process.env.BASELINE_SESSION ?? 'pilot';

  if (
    !Number.isSafeInteger(order) ||
    order < 1 ||
    !/^[a-zA-Z0-9_-]{1,48}$/.test(session)
  )
    throw new Error('Invalid baseline session or order');

  return {
    schemaVersion: 1,
    session,
    order,
    application: {
      revision,
      version: JSON.parse(git('-C', app, 'show', revision + ':package.json'))
        .version,
    },
    tests: {
      revision: git('rev-parse', 'HEAD'),
      dirty: !!git('status', '--porcelain'),
      workload: fingerprint(
        ...git(
          'ls-files',
          '--cached',
          '--others',
          '--exclude-standard',
          '--',
          'tests',
          'compose*.yaml',
          'monitoring/prometheus.yml',
          'infrastructure/Dockerfile',
          'infrastructure/ledger-probe.mjs',
        ).split(/\r?\n/),
      ),
      analysis: fingerprint(
        ...[
          'baseline',
          'verify-baseline',
          'monitor',
          'smoke',
          'soak',
          'mixed',
          'pressure',
        ].map((name) => 'infrastructure/' + name + '.mjs'),
      ),
    },
    workload: referencePlan(),
    environment: {
      runner:
        process.env.GITHUB_ACTIONS === 'true'
          ? (process.env.RUNNER_ENVIRONMENT ?? 'actions')
          : 'local',
      os: platform() + ' ' + release(),
      cpu: cpus()[0].model,
      cpus: cpus().length,
      memory: totalmem(),
      engine: info.ServerVersion,
      dockerOS: info.OperatingSystem,
      dockerCPUs: info.NCPU,
      dockerMemory: info.MemTotal,
      node: process.version,
      compose: docker('compose', 'version', '--short'),
      monitoring: 'local',
      scrapeInterval: readFileSync('monitoring/prometheus.yml', 'utf8').match(
        /scrape_interval:\s*(\w+)/,
      )[1],
      data: 'fresh pinned snapshot',
      ledgerProbe: true,
      cloud: false,
      monitoringImages: docker(
        'compose',
        '-f',
        'compose.monitoring.yaml',
        'images',
        '-q',
      )
        .split(/\r?\n/)
        .sort(),
    },
    telemetry: { missedPolls: 0, incompleteBytes: 0, maxGapMs: 0 },
    status: 'incomplete',
  };
}

export function validateReference(summary, mix) {
  const plan = referencePlan();
  const m = summary.metrics;

  if (
    summary.variant !== 'c' ||
    summary.seconds !== plan.seconds ||
    !isDeepStrictEqual(summary.planned, plan.planned) ||
    !isDeepStrictEqual(
      mix.support,
      supportCounts(plan.vus, plan.planned.extraPurchaseSlot),
    ) ||
    m.http_reqs.values.count !== plan.requests ||
    m.iterations.values.count !== plan.iterations ||
    m.checks.values.passes !== plan.checks ||
    m.checks.values.fails !== 0 ||
    m.http_req_failed.values.rate !== 0 ||
    m.dropped_iterations.values.count !== 0 ||
    ['iterations', 'checks', 'http_req_failed', 'dropped_iterations'].some(
      (name) => !Object.keys(m[name].thresholds ?? {}).length,
    ) ||
    Object.values(m).some((metric) =>
      Object.values(metric.thresholds ?? {}).some((t) => t.ok !== true),
    )
  )
    throw new Error('Invalid full-c counts or thresholds');

  for (const [name, count] of Object.entries(plan.planned)) {
    const stream = mix.streams[name];
    if (
      stream?.samples !== count ||
      stream.errors !== 0 ||
      stream.late !== 0 ||
      !Number.isFinite(stream.p95Ms) ||
      stream.p95Ms < 0
    )
      throw new Error('Invalid reference stream: ' + name);
  }
}

export function verifyArtifacts(directory, run, localPaths = false) {
  if (
    existsSync(resolve(directory, 'stop.json')) ||
    read(directory, 'writes.json').run !== run
  )
    throw new Error('Stopped or mismatched baseline');

  const summary = read(directory, 'mixed-full-c.json');
  const mix = read(directory, 'mix.json');
  validateReference(summary, mix);

  let requests = 0;
  let checks = 0;
  let starts = 0;

  for (const line of readFileSync(resolve(directory, 'samples.jsonl'), 'utf8')
    .trim()
    .split('\n')) {
    const row = JSON.parse(line);

    if (row.type !== 'Point') continue;
    if (row.data.tags.testid !== run)
      throw new Error('Foreign baseline sample');
    if (row.metric === 'http_req_duration') requests++;
    if (row.metric === 'checks') {
      if (row.data.value !== 1) throw new Error('Failed raw check');
      checks++;
    }

    if (row.metric === 'mixed_start_ms') {
      if (row.data.value !== summary.metrics.mixed_start_ms.values.value)
        throw new Error('Mismatched workload window');
      starts++;
    }
  }

  if (
    requests !== summary.metrics.http_reqs.values.count ||
    checks !== summary.metrics.checks.values.passes ||
    starts !== 1
  )
    throw new Error('Incomplete baseline samples');

  const names = [
    'mixed-full-c.json',
    'mix.json',
    'samples.jsonl',
    'writes.json',
  ];
  // The initial local pilot included absolute paths. New archives can move between hosts.
  const digest = createHash('sha256');

  for (const name of names) {
    const path = resolve(directory, name);
    digest.update(localPaths ? path : name).update(readFileSync(path));
  }

  return {
    streams: mix.streams,
    offerCount: mix.offerCount,
    offerBodyChars: mix.offerBodyChars,
    artifacts: digest.digest('hex'),
    ...(!localPaths && { portable: true }),
  };
}

function requireFields(record, keys) {
  if (keys.some((key) => record?.[key] == null || record[key] === ''))
    throw new Error('Incomplete baseline metadata');
}

export function validateManifest(record) {
  const { application, environment, tests, telemetry, result } = record;
  requireFields(record, ['run', 'session', 'order', 'startedAt', 'finishedAt']);
  requireFields(application, ['revision', 'version']);
  requireFields(tests, ['revision', 'dirty', 'workload', 'analysis']);
  requireFields(environment, [
    'runner',
    'os',
    'cpu',
    'cpus',
    'memory',
    'engine',
    'dockerOS',
    'dockerCPUs',
    'dockerMemory',
    'node',
    'compose',
    'k6',
    'monitoringImages',
    'data',
  ]);
  requireFields(telemetry, [
    'series',
    'maxGapMs',
    'missedPolls',
    'incompleteBytes',
  ]);
  requireFields(result, [
    'streams',
    'artifacts',
    'offerCount',
    'offerBodyChars',
  ]);
  if (
    record.schemaVersion !== 1 ||
    record.run !== 'soak-mixed-full-c-default-' + record.startedAt ||
    !(record.finishedAt > record.startedAt) ||
    !Number.isSafeInteger(record.order) ||
    record.order < 1 ||
    !isDeepStrictEqual(record.workload, referencePlan()) ||
    record.cleanup !== true ||
    typeof tests.dirty !== 'boolean' ||
    record.status !== (tests.dirty ? 'pilot' : 'valid') ||
    ![application.revision, tests.revision].every((sha) =>
      /^[a-f0-9]{40}$/.test(sha),
    ) ||
    ![tests.workload, tests.analysis, result.artifacts].every((hash) =>
      /^[a-f0-9]{64}$/.test(hash),
    ) ||
    environment.cloud !== false ||
    environment.monitoring !== 'local' ||
    environment.ledgerProbe !== true ||
    environment.scrapeInterval !== '2s' ||
    environment.monitoringImages.length !== 3 ||
    telemetry.series !== 8 ||
    !(telemetry.maxGapMs >= 0 && telemetry.maxGapMs < 30000)
  )
    throw new Error('Invalid baseline manifest');

  for (const name of ['rolnopol', 'k6']) {
    const service = environment.containers?.[name];
    requireFields(service, ['image', 'id']);
    if (service.cpus !== 2 || service.memory !== 536870912)
      throw new Error('Unexpected service limits');
  }
}

export function saveManifest(directory, manifest) {
  writeFileSync(
    resolve(directory, 'manifest.json'),
    JSON.stringify(manifest, null, 2) + '\n',
  );
}

export function runtimeIdentity(run, image) {
  if (!/^sha256:[a-f0-9]{64}$/.test(image))
    throw new Error('Expected a local application image ID');

  const [platform, layers] = docker(
    'image',
    'inspect',
    image,
    '--format',
    '{{.Os}}/{{.Architecture}} {{json .RootFS.Layers}}',
  ).split(' ');

  return { run, image, platform, layers: JSON.parse(layers) };
}

export function finishBaseline(directory, manifest, project, completed, down) {
  manifest.finishedAt = Date.now();
  manifest.cleanup = false;
  manifest.status = 'invalid';

  try {
    const filter = 'label=com.docker.compose.project=' + project;

    if (!down) return;
    if (
      docker('ps', '-aq', '--filter', filter) ||
      docker('network', 'ls', '-q', '--filter', filter)
    )
      throw new Error('Baseline project still present');

    manifest.cleanup = true;
    if (!completed) return;
    if (
      !manifest.tests.dirty &&
      (git('status', '--porcelain') ||
        git('rev-parse', 'HEAD') !== manifest.tests.revision)
    )
      throw new Error('Test checkout changed during baseline run');

    manifest.runtime = runtimeIdentity(
      manifest.run,
      manifest.environment.containers.rolnopol.id,
    );
    manifest.result = verifyArtifacts(directory, manifest.run);

    const status = manifest.tests.dirty ? 'pilot' : 'valid';
    validateManifest({ ...manifest, status });
    manifest.status = status;
  } finally {
    saveManifest(directory, manifest);
  }
}
