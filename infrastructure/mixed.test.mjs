import assert from 'node:assert/strict';
import test from 'node:test';
import { latency, latencyWindows } from './mixed.mjs';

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
