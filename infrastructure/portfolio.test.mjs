import assert from 'node:assert/strict';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { buildIndex, renderIndex } from './portfolio.mjs';

function history(t) {
  const root = mkdtempSync(join(tmpdir(), 'rolnopol-pages-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, 'runs'));

  function add(id, fields = {}) {
    const dir = join(root, 'runs', id);
    mkdirSync(dir, { recursive: true });

    const run = {
      id,
      profile: 'browsing',
      date: '2026-12-25 10:01:46',
      revision: 'b031ff9',
      environment: 'CI test',
      iterations: 40,
      checks: 248,
      requests: 124,
      rate: '1.84',
      p95: '13.29',
      samples: [0, 1, 6],
      ...fields,
    };

    writeFileSync(join(dir, 'metrics.json'), JSON.stringify(run));
    writeFileSync(join(dir, 'report.html'), 'Original ' + id);
  }

  function build() {
    buildIndex(root);
    return readFileSync(join(root, 'index.html'), 'utf8');
  }

  return { root, add, build };
}

test('rebuilding an empty, single or mixed archive retains the original dashboards', (t) => {
  const { root, add, build } = history(t);

  assert.match(build(), /const runs = \[\];/);

  add('123-1');
  assert.match(build(), /123-1/);

  add('123-2', { profile: 'arrival', date: '2026-12-26 10:01:46' });

  const html = build();

  assert.match(html, /123-2[\s\S]*123-1/);
  assert.equal(build(), html);

  for (const id of ['123-1', '123-2']) {
    assert.equal(
      readFileSync(join(root, 'runs', id, 'report.html'), 'utf8'),
      'Original ' + id,
    );
  }
});

test('reject invalid public metadata before updating the index', (t) => {
  const { root, add, build } = history(t);
  const initial = build();

  for (const fields of [
    { id: '123-3' },
    { profile: 'spike' },
    { samples: [-1] },
    { samples: ['text'] },
    { environment: '<script>' },
    { setup_data: [] },
    { requests: 0 },
  ]) {
    add('123-1', fields);
    assert.throws(build);
  }

  assert.equal(readFileSync(join(root, 'index.html'), 'utf8'), initial);
});

test('embedded JSON cannot close the script or expand replacement patterns', () => {
  const text = '</script><script>$&';
  const json = renderIndex('/*RUNS*/ []', [text]);

  assert(!json.includes('<'));
  assert.deepEqual(JSON.parse(json), [text]);
});

test('published peak counts, rates and percentages agree with the Stage 8 comparison', (t) => {
  const html = history(t).build();
  const peak = html.split('<table id="peak">')[1].split('</table>')[0];
  const cells = Array.from(peak.matchAll(/<td>([^<]+)<\/td>/g), (m) =>
    parseFloat(m[1]),
  );
  const [
    attempts,
    control,
    accepted,
    raised,
    rejected,
    raisedRejected,
    rate,
    raisedRate,
  ] = cells;

  assert.deepEqual(
    [attempts, control, rejected, raisedRejected],
    [480, 480, 280, 0],
  );

  for (const [total, ok, limited, rps] of [
    [attempts, accepted, rejected, rate],
    [control, raised, raisedRejected, raisedRate],
  ]) {
    assert.equal(ok + limited, total);
    assert.equal(Number((ok / 60).toFixed(2)), rps);
    assert(html.includes(Number(((100 * ok) / total).toFixed(1)) + '%'));
    assert(html.includes(ok + ' of ' + total + ' OK'));
  }
});
