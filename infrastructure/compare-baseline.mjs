import console from 'node:console';
import { readFileSync } from 'node:fs';
import process from 'node:process';
import { URL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { createHash } from 'node:crypto';
import { dispersion } from './repeatability.mjs';
import { comparableEnvironment, verifyRun } from './verify-baseline.mjs';

const streams = ['profile', 'offers'];

export function change(value, { medianMs, madMs }, minimumMs) {
  if (
    [value, medianMs, madMs, ...(minimumMs === null ? [] : [minimumMs])].some(
      (n) => !Number.isFinite(n) || n < 0,
    )
  )
    throw new Error('Invalid latency or minimum');

  const deltaMs = value - medianMs;
  const limitMs =
    minimumMs === null ? null : medianMs + Math.max(3 * madMs, minimumMs);

  return {
    p95Ms: value,
    deltaMs,
    deltaPercent: medianMs === 0 ? null : (100 * deltaMs) / medianMs,
    limitMs,
    warning: limitMs === null ? null : value > limitMs,
  };
}

export function compare(reference, record, minimumMs) {
  const { run } = record;

  if (record.status !== 'valid')
    return { run, status: 'invalid', reason: 'Expected a verified clean run' };

  if (
    reference.runs.some(
      (r) =>
        r.run === run ||
        r.artifacts === record.result.artifacts ||
        (r.session === record.session && r.order === record.order),
    )
  )
    return {
      run,
      status: 'invalid',
      reason: 'Reused reference evidence or position',
    };

  const inputs = {
    application: record.application,
    tests: record.tests,
    workload: record.workload,
    environment: comparableEnvironment(record),
    offerCount: record.result.offerCount,
  };
  const differences = Object.keys(inputs).filter(
    (key) => !isDeepStrictEqual(inputs[key], reference[key]),
  );

  if (differences.length) return { run, status: 'incomparable', differences };

  const results = Object.fromEntries(
    streams.map((name) => [
      name,
      change(
        record.result.streams[name].p95Ms,
        reference[name],
        minimumMs[name],
      ),
    ]),
  );
  const warnings = Object.values(results).map((r) => r.warning);

  return {
    run,
    session: record.session,
    order: record.order,
    artifacts: record.result.artifacts,
    status: warnings.includes(true)
      ? 'warning'
      : warnings.includes(null)
        ? 'observed'
        : 'pass',
    ...results,
  };
}

export function loadReference() {
  const read = (name) =>
    readFileSync(
      new URL('../docs/reports/' + name, import.meta.url),
      'utf8',
    ).replaceAll('\r\n', '\n');
  const policy = JSON.parse(read('baseline-rule.json'));
  const source = read('baseline-full-c.json');

  if (
    policy.method !== 'full-c-3mad-v1' ||
    createHash('sha256').update(source).digest('hex') !== policy.referenceSha256
  )
    throw new Error('Unexpected rule or changed reference');

  const reference = JSON.parse(source);

  for (const name of streams) {
    if (
      !isDeepStrictEqual(
        dispersion(reference.runs.map((r) => r.p95Ms[name])),
        reference[name],
      )
    )
      throw new Error('Inconsistent reference statistics');
    change(0, reference[name], policy.minimumMs[name]);
  }

  return { reference, policy };
}

export function summarizeComparisons(runs) {
  const evaluated = runs.filter(
    (r) => r.status === 'warning' || r.status === 'pass',
  );
  return {
    evaluated: evaluated.length,
    warnedRuns: evaluated.filter((r) => r.status === 'warning').length,
    warningsByStream: Object.fromEntries(
      streams.map((name) => [
        name,
        evaluated.filter((r) => r[name].warning).length,
      ]),
    ),
  };
}

if (import.meta.main) {
  const dirs = process.argv.slice(2);

  if (!dirs.length)
    throw new Error('Provide verified full C archive directories');

  const { reference, policy } = loadReference();
  const seen = new Set();
  const runs = dirs.map((dir) => {
    try {
      const record = verifyRun(dir);
      const keys = [
        record.run,
        record.result.artifacts,
        record.session + ':' + record.order,
      ];

      if (keys.some((key) => seen.has(key)))
        throw new Error('Duplicate candidate or session position');

      keys.forEach((key) => seen.add(key));

      return compare(reference, record, policy.minimumMs);
    } catch (error) {
      return { status: 'invalid', directory: dir, reason: error.message };
    }
  });

  if (runs.some((r) => ['invalid', 'incomparable'].includes(r.status)))
    process.exitCode = 1;

  const summary = summarizeComparisons(runs);
  console.log(JSON.stringify({ policy, summary, runs }, null, 2));
}
