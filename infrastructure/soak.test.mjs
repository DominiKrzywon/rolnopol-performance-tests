import assert from 'node:assert/strict';
import test from 'node:test';
import { latency, latencyWindows } from './mixed.mjs';
import { soakStop } from './soak.mjs';
import { bytes } from './monitor.mjs';

test('a transfer timeout explains the failed checks without assuming settlement', () => {
  const rows = [
    { metric: 'checks', check: 'transfer: amount confirmed', value: 1 },
    { ...request('0'), operation: 'transfer', error_code: '1050' },
    { metric: 'checks', check: 'transfer: amount confirmed', value: 0 },
  ];
  assert.match(
    soakStop(rows, 1000, 60000, 900),
    /Transfer timeout.*Confirmed transfers: 1\. Settlement unknown/,
  );
});

test('Docker byte readings reject unavailable values explicitly', () => {
  assert.equal(bytes(' 512MiB'), 512 * 1024 ** 2);
  assert.throws(() => bytes('--'), /Incomplete Docker stats/);
});

const request = (status = '200', value = 1, time = 1) => ({
  metric: 'http_req_duration',
  scenario: 'profile',
  status,
  value,
  time,
});
test('p99 interpolates raw HTTP 200 samples and flags sparse series', () => {
  const points = Array.from({ length: 101 }, (_, i) => request('200', 101 - i));
  assert.deepEqual(latency([...points, request('500', 900)]), {
    samples: 101,
    errors: 1,
    p50Ms: 51,
    p95Ms: 96,
    p99Ms: 100,
    sparseTail: false,
  });
  assert.equal(latency([request(), request('200', 101)]).p99Ms, 100);
  assert.equal(latency(points.slice(0, 12)).sparseTail, true);
  assert.equal(latency([]).p99Ms, null);
});
test('windows keep streams separate and exclude late completions', () => {
  const windows = latencyWindows(
    [
      request('200', 3, 100),
      request('200', 4, 300100),
      request('200', 5, 600100),
    ],
    ['profile', 'offers'],
    100,
    600,
  );
  assert.deepEqual(
    windows.map((w) => w.streams.profile.p99Ms),
    [3, 4],
  );
  assert.equal(windows[0].streams.offers.samples, 0);
});
test('guard stops at the deadline and after 30 seconds without telemetry', () => {
  assert.equal(soakStop([], 29999, 60000, 0), undefined);
  assert.match(soakStop([], 30000, 60000, 0), /telemetry/);
  assert.match(soakStop([], 60000, 60000, 59000), /timeout/);
});
test('guard checks every poll batch including recovered transport failures', () => {
  const stop = (rows) => soakStop(rows, 1000, 60000, 900);
  assert.match(stop([request('429')]), /429/);
  assert.match(stop([request('401')]), /Authentication/);
  assert.match(stop([{ metric: 'checks', value: 0 }]), /Failed/);
  assert.match(
    stop([request('0'), request('0'), request('0'), request()]),
    /transport/,
  );
  const rows = Array(19).fill(request());
  assert.equal(stop([...rows, request('500')]), undefined);
  assert.match(
    stop([...rows, request('500'), request('503')]),
    /server errors/,
  );
});
