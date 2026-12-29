import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import process from 'node:process';
import { URL, pathToFileURL } from 'node:url';

// Only the fields in this public schema may enter the inline script.
function readRun(root, id, local) {
  const hosted = /^\d+-\d+$/.test(id);

  assert(
    hosted || (local && /^(arrival|browsing)-\d{13}$/.test(id)),
    'Invalid report ID',
  );

  const dir = join(root, 'runs', id);
  const report = statSync(join(dir, 'report.html'));

  assert(report.isFile() && report.size > 0, 'Missing report');

  const run = JSON.parse(readFileSync(join(dir, 'metrics.json'), 'utf8'));

  assert.equal(run.id, id);
  assert(['arrival', 'browsing'].includes(run.profile));
  assert(hosted || id.startsWith(run.profile + '-'));
  assert(
    typeof run.revision === 'string' && /^[a-f0-9]{7,40}$/.test(run.revision),
  );
  assert(
    typeof run.environment === 'string' &&
      /^[a-zA-Z0-9 .,()+/-]{1,200}$/.test(run.environment),
  );
  assert(
    typeof run.date === 'string' &&
      /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(run.date),
  );

  for (const n of [run.iterations, run.requests, run.checks])
    assert(Number.isSafeInteger(n) && n > 0);

  for (const n of [run.rate, run.p95])
    assert(typeof n === 'string' && /^\d+\.\d{2}$/.test(n));

  assert(
    Array.isArray(run.samples) &&
      run.samples.length > 0 &&
      run.samples.length <= 600,
  );
  assert(run.samples.every((n) => Number.isSafeInteger(n) && n >= 0));
  assert.deepEqual(Object.keys(run).sort(), [
    'checks',
    'date',
    'environment',
    'id',
    'iterations',
    'p95',
    'profile',
    'rate',
    'requests',
    'revision',
    'samples',
  ]);

  return run;
}

export function renderIndex(template, runs) {
  const marker = '/*RUNS*/ []';

  assert.equal(template.split(marker).length, 2);

  return template.replace(marker, () =>
    JSON.stringify(runs).replaceAll('<', '\\u003c'),
  );
}

export function buildIndex(root, { local = false } = {}) {
  const runs = readdirSync(join(root, 'runs'))
    .map((id) => readRun(root, id, local))
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  const template = readFileSync(
    new URL('./preview.html', import.meta.url),
    'utf8',
  );

  writeFileSync(join(root, 'index.html'), renderIndex(template, runs));
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  buildIndex('site');
}
