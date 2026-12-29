import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import process from 'node:process';
import console from 'node:console';
import { points } from './pressure.mjs';

const ids = process.argv.slice(2);
const order = 'abcbcacab';

if (ids.length !== order.length || new Set(ids).size !== order.length)
  throw new Error('Provide nine distinct run IDs in ABC, BCA, CAB order');

const runs = ids.map((id, index) => {
  const variant = order[index];

  if (!new RegExp('^mixed-full-' + variant + '-default-[0-9]+$').test(id))
    throw new Error('Unexpected variant or run ID: ' + id);

  const dir = resolve('results/monitor', id);
  const read = (name) =>
    JSON.parse(readFileSync(resolve(dir, name + '.json'), 'utf8'));
  const mix = read('mix');
  const writes = read('writes');
  const { metrics } = read('mixed-full-' + variant);
  const expected = { profile: 300, offers: 120, account: 90, history: 48 };

  if (variant === 'b') Object.assign(expected, { transfer: 30, purchase: 12 });
  if (variant === 'c')
    Object.assign(expected, { extraTransferSlot: 30, extraPurchaseSlot: 12 });

  const http = variant === 'a' ? 624 : 670;

  if (
    mix.seconds !== 300 ||
    mix.variant !== variant ||
    writes.run !== id ||
    writes.samples.length !== (variant === 'b' ? 42 : 0) ||
    metrics.http_reqs.values.count !== http ||
    metrics.checks.values.passes !== 2 * http + 8 ||
    metrics.checks.values.fails ||
    metrics.dropped_iterations.values.count ||
    metrics.http_req_failed.values.rate !== 0 ||
    Object.values(metrics).some((m) =>
      Object.values(m.thresholds ?? {}).some((t) => !t.ok),
    ) ||
    Object.keys(mix.streams).length !== Object.keys(expected).length ||
    Object.entries(expected).some(([name, count]) => {
      const s = mix.streams[name];
      return (
        s?.attempts !== count ||
        s.target !== count ||
        s.late !== 0 ||
        !Number.isFinite(s.p50Ms) ||
        !Number.isFinite(s.p95Ms)
      );
    })
  )
    throw new Error('Incomplete or inconsistent run: ' + id);

  const requests = points(dir).filter(
    (p) =>
      p.metric === 'http_req_duration' && p.scenario && p.operation !== 'login',
  );
  const posts = requests.filter((p) => p.method === 'POST');
  const reads = requests.filter((p) =>
    ['profile', 'offers', 'account', 'history'].includes(p.scenario),
  );

  if (
    reads.length !== 558 ||
    posts.length !== writes.samples.length ||
    requests.some((p) => p.testid !== id)
  )
    throw new Error('Unexpected raw samples: ' + id);

  const inside = reads.filter((r) =>
    posts.some((w) => w.time - w.value < r.time - r.value && r.time < w.time),
  );

  return {
    id,
    variant,
    streams: mix.streams,
    insideWrites: inside.length,
    peakApi: mix.peakApiStartsPer30s,
    offers: mix.offerCount,
    ledger: writes.medianMs,
    peaks: writes.peaks,
  };
});

const comparisons = [];

for (let i = 0; i < runs.length; i += 3) {
  const round = Object.fromEntries(
    runs.slice(i, i + 3).map((r) => [r.variant, r.streams]),
  );
  for (const name of ['profile', 'offers', 'account', 'history']) {
    const [a, b, c] = ['a', 'b', 'c'].map((key) => round[key][name].p95Ms);
    comparisons.push({
      round: i / 3 + 1,
      name,
      a,
      b,
      c,
      bMinusA: b - a,
      bMinusC: b - c,
    });
  }
}

console.log(JSON.stringify({ runs, comparisons }, null, 2));
