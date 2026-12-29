import console from 'node:console';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import process from 'node:process';
import {
  comparableEnvironment,
  verifyRun,
  verifySeries,
} from './verify-baseline.mjs';

function median(sorted) {
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function dispersion(values) {
  if (!values.length || values.some((v) => !Number.isFinite(v) || v < 0))
    throw new Error('Expected non-negative p95 measurements');

  const sorted = [...values].sort((a, b) => a - b);
  const medianMs = median(sorted);
  const madMs = median(
    sorted.map((v) => Math.abs(v - medianMs)).sort((a, b) => a - b),
  );

  return {
    minMs: sorted[0],
    maxMs: sorted.at(-1),
    medianMs,
    madMs,
    relativeMadPercent: medianMs > 0 ? (100 * madMs) / medianMs : null,
  };
}

export function summarize(records) {
  if (records.length !== 5)
    throw new Error('Provide exactly five reference runs');

  verifySeries(records);

  const ordered = [...records].sort((a, b) => a.startedAt - b.startedAt);
  const positions = new Map();
  const runs = ordered.map((record, index) => {
    const {
      run,
      session,
      order,
      startedAt,
      finishedAt,
      result,
      peaks,
      telemetry,
    } = record;

    if (index && startedAt < ordered[index - 1].finishedAt)
      throw new Error('Overlapping reference runs');

    if (order <= (positions.get(session) ?? 0))
      throw new Error('Session order disagrees with timestamps');

    positions.set(session, order);

    for (const service of ['rolnopol', 'k6']) {
      for (const metric of ['cpu_percent', 'memory_bytes']) {
        const value = peaks?.[metric]?.[service];
        if (
          !Number.isFinite(value) ||
          value < 0 ||
          (metric === 'memory_bytes' && !value)
        )
          throw new Error('Missing resource peaks for ' + run);
      }
    }

    const p95Ms = Object.fromEntries(
      ['profile', 'offers'].map((name) => [name, result.streams[name].p95Ms]),
    );

    return {
      run,
      session,
      order,
      startedAt,
      finishedAt,
      p95Ms,
      peaks,
      telemetry,
      offerBodyChars: result.offerBodyChars,
      artifacts: result.artifacts,
      imageIndex: record.environment.containers.rolnopol.id,
      imageManifest: record.runtime?.digest,
    };
  });

  if (positions.size < 2)
    throw new Error('Collect references across at least two sessions');

  const first = ordered[0];

  return {
    method: 'full-c-p95-mad-v1',
    application: first.application,
    tests: first.tests,
    environment: comparableEnvironment(first),
    workload: first.workload,
    offerCount: first.result.offerCount,
    runs,
    profile: dispersion(runs.map((r) => r.p95Ms.profile)),
    offers: dispersion(runs.map((r) => r.p95Ms.offers)),
  };
}

if (import.meta.main) {
  const records = process.argv.slice(2).map((directory) => {
    const record = verifyRun(directory);
    const { peaks } = JSON.parse(
      readFileSync(resolve(directory, 'writes.json'), 'utf8'),
    );

    return { ...record, peaks };
  });
  console.log(JSON.stringify(summarize(records), null, 2));
}
