import assert from 'node:assert/strict';
import test from 'node:test';
import { deliveryReason } from './cloud.mjs';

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
