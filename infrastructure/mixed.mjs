import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { percentile, points } from './pressure.mjs';

export function latency(samples) {
  const ok = samples.filter((p) => p.status === '200');
  return {
    samples: ok.length,
    errors: samples.length - ok.length,
    p50Ms: percentile(ok, 0.5),
    p95Ms: percentile(ok, 0.95),
    p99Ms: percentile(ok, 0.99),
    sparseTail: ok.length < 100,
  };
}

export function latencyWindows(requests, names, start, seconds) {
  const windows = [];

  for (let offset = 0; offset < seconds; offset += 300) {
    const duration = Math.min(300, seconds - offset);
    const from = start + offset * 1000;
    const rows = requests.filter(
      (p) => p.time >= from && p.time < from + duration * 1000,
    );
    const streams = Object.fromEntries(
      names.map((name) => [
        name,
        latency(rows.filter((p) => p.scenario === name)),
      ]),
    );

    windows.push({ offset, seconds: duration, streams });
  }

  return windows;
}

// Only compare business requests. Setup and teardown also read balances.
export function saveMix(directory, { metrics, planned, seconds, variant }) {
  const samples = points(directory);
  const http = samples.filter((p) => p.metric === 'http_req_duration');
  const business = http.filter((p) => p.scenario && p.operation !== 'login');
  const checks = samples.filter((p) => p.metric === 'checks');
  const start = metrics.mixed_start_ms.values.value;
  const end = start + seconds * 1000;
  const streams = {};

  if (
    !Number.isFinite(start) ||
    http.length !== metrics.http_reqs.values.count ||
    business.length +
      metrics['http_reqs{scenario:warmup,operation:login}'].values.count !==
      metrics.iterations.values.count ||
    checks.length !== metrics.checks.values.passes ||
    checks.some((p) => !p.value)
  )
    throw new Error('Mixed sample totals disagree with k6');

  for (const [name, target] of Object.entries(planned)) {
    const requests = business.filter((p) => p.scenario === name);
    const operation = requests[0]?.operation;
    const timings =
      metrics[
        `http_req_duration{scenario:${name},operation:${operation},status:200}`
      ]?.values;

    if (
      requests.length !== target ||
      timings?.count !== target ||
      requests.some(
        (p) =>
          p.status !== '200' || p.operation !== operation || p.time < start,
      )
    )
      throw new Error('Unexpected mixed requests for ' + name);

    const late = requests.filter((p) => p.time >= end).length;
    streams[name] = {
      operation,
      target,
      attempts: requests.length,
      share: requests.length / business.length,
      attemptsPerSecond: requests.length / seconds,
      successesPerSecond: (requests.length - late) / seconds,
      late,
      ...latency(requests),
    };
  }

  const support = {};

  for (const p of http) {
    if (!p.scenario || p.operation === 'login')
      support[p.operation] = (support[p.operation] ?? 0) + 1;
  }

  const apiStarts = http
    .filter((p) => !['register', 'login'].includes(p.operation))
    .map((p) => p.time - p.value)
    .sort((a, b) => a - b);
  let peak = 0,
    left = 0;

  for (const [right, time] of apiStarts.entries()) {
    while (time - apiStarts[left] >= 30000) left++;
    peak = Math.max(peak, right - left + 1);
  }

  const result = {
    variant,
    seconds,
    streams,
    windows: latencyWindows(business, Object.keys(planned), start, seconds),
    support,
    peakApiStartsPer30s: peak,
    sampledPeakVUs: Math.max(
      ...samples.filter((p) => p.metric === 'vus').map((p) => p.value),
    ),
    offerCount: metrics.mixed_offer_count.values,
    offerBodyChars: metrics.mixed_offer_body_chars.values,
  };

  writeFileSync(
    resolve(directory, 'mix.json'),
    JSON.stringify(result, null, 2) + '\n',
  );

  return result;
}
