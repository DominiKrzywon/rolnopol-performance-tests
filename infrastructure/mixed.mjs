import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { points } from './pressure.mjs';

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
      p50Ms: timings.med,
      p95Ms: timings['p(95)'],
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
}
