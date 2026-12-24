import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { mkdirSync, readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import process from 'node:process';
import { publication, publicReport } from './pages.mjs';

function localPreview([, , source, id, revision, environment]) {
  const match = /^(browsing|arrival)-(\d{13})$/.exec(id);
  assert(match && /^[a-f0-9]{7,40}$/.test(revision));
  assert(/^[a-zA-Z0-9 .,()+/-]{1,200}$/.test(environment ?? ''));
  return {
    source,
    id,
    revision,
    environment,
    profile: match[1],
    timestamp: Number(match[2]),
  };
}
const pages = process.argv[2] === '--pages';
const {
  source = 'results/load',
  id,
  revision,
  environment,
  profile,
  timestamp,
} = pages ? publication() : localPreview(process.argv);
const base = source + '/' + profile;
const html = readFileSync(base + '.html', 'utf8');
const payload = html.match(/gzip; base64">([^<]+)<\/script>/);
assert(payload, 'Expected a compressed k6 dashboard');
const events = gunzipSync(Buffer.from(payload[1], 'base64')).toString();
assert(
  !/bearer|password|token|@|https?:|api[_-]?key/i.test(events),
  'Review dashboard data before sharing',
);
const decoded = events
  .trim()
  .split('\n')
  .map((line) => JSON.parse(line));
const start = decoded.find((e) => e.event === 'start').data[0][0];
if (!pages) assert(Math.abs(start - timestamp) < 30000);
assert(
  decoded.find((e) => e.event === 'param').data.scriptPath ===
    'file:///tests/load/' + profile + '.test.ts',
);
const { metrics } = JSON.parse(readFileSync(base + '.json', 'utf8'));
const thresholds = Object.values(metrics).flatMap((m) =>
  Object.values(m.thresholds ?? {}),
);
assert(thresholds.length && thresholds.every((t) => t.ok));
assert.equal(metrics.http_req_failed.values.rate, 0);
assert.equal(metrics.checks.values.rate, 1);
// Snapshot columns follow the sorted set of metrics known at that event.
const keys = [],
  samples = [];
for (const event of decoded) {
  if (event.event === 'metric') {
    keys.push(...Object.keys(event.data));
    keys.sort();
  }
  if (event.event === 'snapshot')
    samples.push(event.data[keys.indexOf('http_reqs')]?.[0] ?? 0);
}
assert.equal(decoded.find((e) => e.event === 'param').data.period, 1000);
const record = {
  samples,
  id,
  revision,
  environment,
  profile,
  date: new Date(start).toISOString().slice(0, 19).replace('T', ' '),
  iterations: metrics.iterations.values.count,
  requests: metrics.http_reqs.values.count,
  checks: metrics.checks.values.passes,
  rate: metrics.http_reqs.values.rate.toFixed(2),
  p95: metrics.http_req_duration.values['p(95)'].toFixed(2),
};
assert(
  [record.requests, record.iterations, record.checks].every(
    (value) => Number.isSafeInteger(value) && value > 0,
  ),
);
const report = pages ? publicReport(html, payload[1], decoded, profile) : html;
const root = pages ? 'public' : 'results/preview';
const dir = root + '/runs/' + id;
mkdirSync(dir, { recursive: true });
writeFileSync(dir + '/report.html', report);
writeFileSync(dir + '/metrics.json', JSON.stringify(record));
const runs = readdirSync(root + '/runs')
  .map((name) =>
    JSON.parse(readFileSync(root + '/runs/' + name + '/metrics.json', 'utf8')),
  )
  .sort((a, b) => b.date.localeCompare(a.date));
const page = readFileSync('infrastructure/preview.html', 'utf8');
writeFileSync(
  root + '/index.html',
  page.replace('/*RUNS*/ []', () =>
    JSON.stringify(runs).replaceAll('<', '\\u003c'),
  ),
);
