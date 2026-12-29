import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { peak } from '../tests/stress/schedule.ts';
import { users } from '../tests/load/options.ts';

export function percentile(samples, fraction) {
  const sorted = samples.map((p) => p.value).sort((a, b) => a - b);

  if (!sorted.length) return null;

  const i = (sorted.length - 1) * fraction;
  const low = sorted[Math.floor(i)];

  return low + (sorted[Math.ceil(i)] - low) * (i % 1);
}

function stats(reads, seconds) {
  const ok = reads.filter((p) => p.status === '200');
  const rejected = reads.filter((p) => p.status === '429');

  return {
    count: reads.length,
    accepted: ok.length,
    rejected: rejected.length,
    serverErrors: reads.filter((p) => Number(p.status) >= 500).length,
    rps: reads.length / seconds,
    acceptedRps: ok.length / seconds,
    p50: percentile(ok, 0.5),
    p95: percentile(ok, 0.95),
    p99: percentile(ok, 0.99),
    rejectedP95: percentile(rejected, 0.95),
  };
}

export function analyze(samples, stages, metrics) {
  const start = samples.find((p) => p.metric === 'scenario_start_ms')?.value;
  const vus = samples.filter((p) => p.metric === 'vus');
  const requests = samples.filter((p) => p.metric === 'http_req_duration');
  const operations = ['profile', 'offers', 'financialAccount'];
  const reads = requests.filter((p) => operations.includes(p.operation));
  const checks = samples.filter((p) => p.metric === 'checks');
  const rejected = reads.filter((p) => p.status === '429');

  if (
    !start ||
    requests.length !== metrics.http_reqs.values.count ||
    checks.length !== 2 * requests.length ||
    requests.length !== peak * 2 + reads.length ||
    operations.some(
      (op) =>
        reads.filter((p) => p.operation === op).length !==
        metrics.iterations.values.count,
    ) ||
    !vus.some((p) => p.value === peak)
  )
    throw new Error('Incomplete pressure samples or iterations');

  const phases = {};
  let cursor = start;

  for (const { phase, seconds } of stages) {
    const end = cursor + seconds * 1000;
    const group = reads.filter((p) => p.time >= cursor && p.time < end);
    phases[phase] = {
      ...stats(group, seconds),
      operations: Object.fromEntries(
        operations.map((op) => [
          op,
          stats(
            group.filter((p) => p.operation === op),
            seconds,
          ),
        ]),
      ),
    };
    cursor = end;
  }

  const base = phases.baseline;
  const recoveryStart = cursor - stages.at(-1).seconds * 1000;
  let recoverySeconds = null;
  let functionalSeconds = null;
  let stableSince = null;
  let passingWindows = 0;
  let totalWindows = 0;

  for (let t = recoveryStart; t + 30000 <= cursor; t += 1000) {
    const window = (p) => p.time >= t && p.time < t + 30000;
    const current = stats(reads.filter(window), 30);
    const active = vus.filter(window);
    totalWindows++;

    const functional =
      active.length >= 28 &&
      active.every((p) => p.value === users) &&
      current.count > 0 &&
      current.accepted === current.count &&
      !checks.some((p) => window(p) && !p.value);
    const offset = (t - recoveryStart) / 1000;

    if (functional) functionalSeconds ??= offset;
    if (
      functional &&
      current.acceptedRps >= base.acceptedRps * 0.9 &&
      current.p95 !== null &&
      current.p95 <= base.p95 * 1.2
    ) {
      recoverySeconds ??= offset;
      stableSince ??= offset;
      passingWindows++;
    } else stableSince = null;
  }

  const failures = checks.filter((p) => !p.value).length;
  const valid =
    failures === 2 * rejected.length &&
    reads.every((p) => ['200', '429'].includes(p.status)) &&
    requests.filter((p) => p.operation === 'register' && p.status === '201')
      .length === peak &&
    requests.filter((p) => p.operation === 'login' && p.status === '200')
      .length === peak &&
    recoverySeconds !== null &&
    base.accepted === base.count &&
    base.count > 0;

  return {
    start,
    phases,
    failures,
    first429: rejected[0]?.phase ?? null,
    recoverySeconds,
    functionalSeconds,
    sustainedSeconds:
      stableSince !== null && stages.at(-1).seconds - stableSince >= 60
        ? stableSince
        : null,
    passingWindows,
    totalWindows,
    valid,
  };
}

export function saveAnalysis(directory, stages, metrics, profile) {
  const result = analyze(points(directory), stages, metrics);
  result.profile = profile;
  result.apiLimitPer30s = profile === 'capacity' ? 300 : 100;
  if (profile === 'capacity' && result.failures) result.valid = false;
  writeFileSync(
    resolve(directory, 'phases.json'),
    JSON.stringify(result, null, 2) + '\n',
  );
  if (!result.valid)
    throw new Error(
      'Unexpected failures or recovery not confirmed. Inspect phases.json',
    );
}

export function points(directory) {
  const file = resolve(directory, 'samples.jsonl');

  if (!existsSync(file)) return [];

  const lines = readFileSync(file, 'utf8').split('\n');
  // The writer can still be flushing the final line.
  lines.pop();

  return lines
    .filter(
      (line) =>
        line.includes('"Point"') &&
        /"(http_req_duration|checks|scenario_start_ms|vus)"/.test(line),
    )
    .map((line) => JSON.parse(line))
    .map(({ metric, data }) => ({
      metric,
      time: Date.parse(data.time),
      value: data.value,
      ...data.tags,
    }))
    .sort((a, b) => a.time - b.time);
}

export function stopReason(samples, now, allRequests = false) {
  const requests = samples.filter((p) => p.metric === 'http_req_duration');

  if (
    requests.some(
      (p) =>
        ['login', 'register'].includes(p.operation) && Number(p.status) >= 400,
    )
  )
    return 'Authentication failed';

  if (
    requests.length >= 3 &&
    requests.some(
      (p, i) =>
        i >= 2 &&
        Number(p.status) === 0 &&
        Number(requests[i - 1].status) === 0 &&
        Number(requests[i - 2].status) === 0,
    )
  )
    return 'Three consecutive transport failures';

  const reads = allRequests ? requests : requests.filter((p) => p.phase);

  if (reads.length && (allRequests || now - reads[0].time >= 30000)) {
    const recent = reads.filter((p) => p.time > now - 30000);
    if (
      recent.length >= 20 &&
      recent.filter((p) => Number(p.status) >= 500).length >
        recent.length * 0.05
    )
      return 'More than 5% server errors in 30s';
  }
}
