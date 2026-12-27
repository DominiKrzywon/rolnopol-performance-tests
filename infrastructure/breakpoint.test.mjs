import assert from 'node:assert/strict';
import test from 'node:test';
import { analyzePhase } from './breakpoint.mjs';
import { deliveryReason } from './cloud.mjs';

test('flat demand with a growing queue needs two rising wait windows', () => {
  const rows = Array.from({ length: 60 }, (_, i) => ({
    begin: (i * 20000) / 6,
    time: (i + 1) * 4010,
    status: '200',
    value: 4010 + i * 677,
    waitMs: i * 677,
  }));
  const result = analyzePhase(rows, 0, 200, 6);
  assert.equal(result.candidate, true);
  assert.equal(result.drainMs, 40600);
  assert.equal(result.windows.at(-1).pending, 11);
  assert.equal(
    analyzePhase(
      rows.map((p) => ({ ...p, waitMs: 0 })),
      0,
      200,
      6,
    ).candidate,
    false,
  );
});

test('a completion exactly at the boundary belongs to the next window', () => {
  const rows = [
    { begin: 36000, time: 40000, status: '200', value: 4000, waitMs: 0 },
  ];
  const result = analyzePhase(rows, 0, 80, 3);
  assert.deepEqual(
    result.windows.map((w) => w.pending),
    [1, 0],
  );
  assert.equal(result.candidate, false);
});

test('remote write diagnostics retain only allowlisted details', () => {
  assert.equal(
    deliveryReason(
      'component=remote status=429 err-mimir-rate-limit confidential',
    ),
    'HTTP 429, err-mimir-rate-limit',
  );
  assert.equal(
    deliveryReason('component=remote i/o timeout confidential'),
    'timeout',
  );
});
