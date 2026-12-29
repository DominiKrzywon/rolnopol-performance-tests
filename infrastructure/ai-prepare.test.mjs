import assert from 'node:assert/strict';
import test from 'node:test';
import { evidence, prepare, report } from './ai-prepare.mjs';

const id = 'spike-1798197334735';

function fixture() {
  const start = 1798197359566;
  const count = (count) => ({ values: { count } });
  const metrics = {
    scenario_start_ms: { values: { value: start } },
    http_reqs: count(862),
    iterations: count(282),
    'http_reqs{operation:login}': count(8),
    'http_reqs{operation:profile}': count(282),
    'http_reqs{operation:offers}': count(282),
    'http_reqs{operation:financialAccount}': count(282),
    http_req_failed: { values: { passes: 280, fails: 582 } },
    checks: { values: { passes: 1164, fails: 560 } },
  };
  const phases = {
    baseline: { count: 120, rejected: 0 },
    'hold-8': { count: 480, accepted: 200, rejected: 280 },
    down: { count: 6, rejected: 0 },
    recovery: { count: 240, rejected: 0 },
  };
  const original = {
    start,
    valid: true,
    failures: 560,
    first429: 'hold-8',
    recoverySeconds: 12,
  };
  const archived = {
    ...original,
    phases,
    profile: 'spike',
    apiLimitPer30s: 100,
  };
  const recovery = {
    ...original,
    functionalSeconds: 0,
    sustainedSeconds: null,
    passingWindows: 27,
    totalWindows: 91,
  };
  const replay = {
    ...recovery,
    phases: { ...phases, 'hold-8': { ...phases['hold-8'] } },
  };
  return [id, metrics, archived, recovery, replay];
}

test('replay keeps authentication separate and distinguishes zero from missing recovery', () => {
  const input = fixture();
  input[1].extra = 'fake-token';

  const data = evidence(...input);
  const table = report(data);

  assert.deepEqual(data, evidence(...fixture()));
  assert.match(table, /reads \| 480 /);
  assert.match(table, /http200 \| 200 /);
  assert.match(table, /functionalSeconds \| 0 /);
  assert.match(table, /sustainedSeconds \| unknown /);
  assert.doesNotMatch(JSON.stringify(data) + table, /fake-token/);
});

test('reject mixed runs, injected text and inconsistent counts', () => {
  const input = fixture();
  input[2].phases['hold-8'].accepted = 'fake-token';
  assert.throws(() => evidence(...input), /disagrees/);

  const mixed = fixture();
  mixed[3].start++;
  assert.throws(() => evidence(...mixed), /disagrees/);

  const totals = fixture();
  totals[1].checks.values.fails--;
  assert.throws(() => evidence(...totals), /totals/);
});

test('reject traversal and missing archives before reading samples', () => {
  assert.throws(() => prepare('../' + id), /reviewed/);
  assert.throws(() => prepare(id, import.meta.filename), /ENOTDIR|ENOENT/);
});
