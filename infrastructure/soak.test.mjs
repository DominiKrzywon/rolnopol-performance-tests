import assert from 'node:assert/strict';
import test from 'node:test';
import { soakStop } from './soak.mjs';

const request = (status = '200') => ({
  metric: 'http_req_duration',
  status,
  time: 1,
});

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
