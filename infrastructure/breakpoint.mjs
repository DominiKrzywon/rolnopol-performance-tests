import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { points, percentile } from './pressure.mjs';
import { latency } from './mixed.mjs';

export function analyzePhase(rows, start, seconds, rate) {
  const windows = [];
  let pending = 0;
  let rising = 0;
  let candidate = false;

  for (let offset = 0; offset < seconds; offset += 40) {
    const from = start + offset * 1000;
    const until = from + 40000;
    const starts = rows.filter(
      (p) => p.begin >= from && p.begin < until,
    ).length;
    const completed = rows.filter((p) => p.time >= from && p.time < until);
    const waitMs = percentile(
      completed.map((p) => ({ value: p.waitMs })),
      0.5,
    );
    const previous = windows.at(-1);

    pending += starts - completed.length;

    const queueGrowing =
      previous &&
      pending > previous.pending &&
      completed.length < 2 * rate &&
      waitMs !== null &&
      previous.waitMs !== null &&
      waitMs > previous.waitMs;

    rising = queueGrowing ? rising + 1 : 0;
    if (rising >= 2) candidate = true;

    windows.push({
      offset,
      starts,
      completed: completed.length,
      pending,
      waitMs,
      ...latency(completed),
    });
  }

  const end = start + seconds * 1000;

  return {
    rate: rate / 20,
    windows,
    candidate,
    drainMs: Math.max(0, ...rows.map((p) => p.time - end)),
    ...latency(rows),
  };
}

export function saveBreakpoint(
  directory,
  { metrics, seconds, rate, recovery },
) {
  const { samples } = JSON.parse(
    readFileSync(resolve(directory, 'writes.json'), 'utf8'),
  );
  const rows = points(directory).filter(
    (p) => p.metric === 'http_req_duration' && p.operation === 'transfer',
  );

  if (rows.length !== samples.length || rows.some((p) => p.status !== '200'))
    throw new Error('Incomplete transfer evidence');

  // The ledger serializes writes. Match its completion order to client completions.
  rows.forEach((p, i) => {
    p.begin = p.time - p.value;
    p.waitMs = samples[i].waitMs;
  });

  const start = metrics.demand_start_ms.values.min;

  function phase(name, from, starts) {
    const requests = rows.filter((p) => p.scenario === name);

    if (requests.length !== (seconds * starts) / 20)
      throw new Error('Missing starts in ' + name);

    return analyzePhase(requests, from, seconds, starts);
  }

  const demand = phase('demand', start, rate);
  const result = { demand };

  if (recovery)
    result.recovery = phase('recovery', start + (seconds + 35) * 1000, 3);

  writeFileSync(
    resolve(directory, 'breakpoint-analysis.json'),
    JSON.stringify(result, null, 2),
  );

  return result;
}
