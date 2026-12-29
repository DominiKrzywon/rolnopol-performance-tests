import { lstatSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { argv, stdout } from 'node:process';
import { isDeepStrictEqual } from 'node:util';
import { schedules } from '../tests/stress/schedule.ts';
import { analyze, points } from './pressure.mjs';

// Historical provenance from docs/reports/stress-and-spike.md.
const runs = new Map([
  ['spike-1798197334735', { start: 1798197359566, limit: 100 }],
  ['capacity-1798197613354', { start: 1798197638161, limit: 300 }],
]);

function lookup(id) {
  if (!runs.has(id)) throw new Error('Expected a reviewed Stage 8 run ID');
  return runs.get(id);
}

export function evidence(id, metrics, archived, recovery, replay) {
  const { start, limit } = lookup(id);
  const { phases, ...timing } = replay;
  const {
    functionalSeconds,
    sustainedSeconds,
    passingWindows,
    totalWindows,
    ...original
  } = timing;
  const expected = {
    ...original,
    phases,
    profile: id.split('-')[0],
    apiLimitPer30s: limit,
  };
  if (
    !timing.valid ||
    timing.start !== start ||
    !isDeepStrictEqual(archived, expected) ||
    !isDeepStrictEqual(recovery, timing)
  )
    throw new Error('Archived analysis disagrees with sample replay');

  const hold = phases['hold-8'];
  const requests = metrics.http_reqs.values.count;
  const iterations = metrics.iterations.values.count;
  const rejected = Object.values(phases).reduce(
    (sum, p) => sum + p.rejected,
    0,
  );
  const checks = metrics.checks.values;
  const failed = metrics.http_req_failed.values;
  if (
    metrics.scenario_start_ms.values.value !== start ||
    requests !== 16 + iterations * 3 ||
    Object.values(phases).reduce((sum, p) => sum + p.count, 0) !==
      requests - 16 ||
    ['profile', 'offers', 'financialAccount'].some(
      (op) =>
        metrics['http_reqs{operation:' + op + '}'].values.count !== iterations,
    ) ||
    metrics['http_reqs{operation:login}'].values.count !== 8 ||
    hold.accepted + hold.rejected !== hold.count ||
    failed.passes !== rejected ||
    failed.fails !== requests - rejected ||
    checks.fails !== 2 * rejected ||
    checks.fails !== timing.failures ||
    checks.passes !== 2 * requests - checks.fails
  )
    throw new Error('Inconsistent request or check totals');

  const facts = [];
  function fact(key, value, unit, phase, source) {
    if (value !== null && (!Number.isSafeInteger(value) || value < 0))
      throw new Error('Invalid numeric evidence');
    facts.push({ id: key, value, unit, phase, source });
  }

  fact('limit', limit, 'requests/30s', 'run', 'phases.json#apiLimitPer30s');
  fact(
    'requests',
    requests,
    'requests',
    'run',
    'spike.json#metrics.http_reqs.values.count',
  );
  fact(
    'iterations',
    iterations,
    'iterations',
    'run',
    'spike.json#metrics.iterations.values.count',
  );
  fact(
    'failedChecks',
    checks.fails,
    'checks',
    'run',
    'spike.json#metrics.checks.values.fails',
  );
  for (const [key, field] of [
    ['reads', 'count'],
    ['http200', 'accepted'],
    ['http429', 'rejected'],
  ])
    fact(
      key,
      hold[field],
      'reads',
      'hold-8',
      'phases.json#phases.hold-8.' + field,
    );
  for (const [key, value] of Object.entries({
    functionalSeconds,
    recoverySeconds: timing.recoverySeconds,
    sustainedSeconds,
    passingWindows,
    totalWindows,
  }))
    fact(
      key,
      value,
      key.endsWith('Seconds') ? 's' : 'windows',
      'recovery',
      'recovery.json#' + key,
    );

  return {
    version: 1,
    runId: id,
    provenance: {
      source: 'docs/reports/stress-and-spike.md',
      app: 'Rolnopol 1.128.0 (224c68d)',
      tests: 'bdadd71 with local Stage 8 changes',
      exactDiff: null,
      k6: '2.4.0',
      environment:
        'Linux containers on Windows, 12 shared CPUs, 16700420096 bytes, no service limits, internal network, local monitoring',
      workload:
        '2 to 8 VUs, 60 s hold, 3 s pause, 8 registrations and 8 logins outside read counts',
    },
    facts,
  };
}

export function report({ runId, provenance, facts }) {
  return [
    '# ' + runId,
    '',
    provenance.app +
      ', ' +
      provenance.tests +
      ' (exact diff unknown), k6 ' +
      provenance.k6,
    '',
    provenance.environment,
    '',
    provenance.workload,
    '',
    '| Phase | Metric | Value | Unit | Source |',
    '| --- | --- | ---: | --- | --- |',
    ...facts.map(
      (f) =>
        '| ' +
        [f.phase, f.id, f.value ?? 'unknown', f.unit, f.source].join(' | ') +
        ' |',
    ),
    '',
    'Recovery offsets mark window starts. Unknown means no qualifying observation was recorded.',
    '',
  ].join('\n');
}

function checkFile(path, maxBytes) {
  const file = lstatSync(path);
  if (!file.isFile() || file.size > maxBytes)
    throw new Error('Unexpected evidence file or size');
}

export function prepare(id, root = join('results', 'monitor')) {
  lookup(id);
  const dir = join(root, id);
  if (!lstatSync(dir).isDirectory()) throw new Error('Invalid run directory');
  function read(name) {
    const path = join(dir, name + '.json');
    checkFile(path, 65536);
    try {
      return JSON.parse(readFileSync(path, 'utf8'));
    } catch {
      throw new Error('Unreadable ' + name + '.json');
    }
  }
  const { metrics } = read('spike');
  const archived = read('phases');
  const recovery = read('recovery');
  checkFile(join(dir, 'samples.jsonl'), 5 * 1024 * 1024);
  return evidence(
    id,
    metrics,
    archived,
    recovery,
    analyze(points(dir), schedules.spike, metrics),
  );
}

if (import.meta.main) {
  if (argv.length !== 3) throw new Error('Provide exactly one Stage 8 run ID');
  const data = prepare(argv[2]);
  const dir = join('results', 'ai', data.runId);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'facts.json'), JSON.stringify(data, null, 2) + '\n');
  writeFileSync(join(dir, 'report.md'), report(data));
  stdout.write(report(data));
}
