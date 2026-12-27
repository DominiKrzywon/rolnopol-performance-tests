import assert from 'node:assert/strict';
import test from 'node:test';
import { change, compare, loadReference } from './compare-baseline.mjs';

const { reference, policy } = loadReference();
const limits = policy.minimumMs;
function candidate() {
  return {
    run: 'synthetic',
    session: 'trial',
    order: 1,
    status: 'valid',
    application: reference.application,
    tests: reference.tests,
    environment: reference.environment,
    workload: reference.workload,
    result: {
      offerCount: reference.offerCount,
      artifacts: 'synthetic',
      streams: {
        profile: { p95Ms: reference.profile.medianMs },
        offers: { p95Ms: reference.offers.medianMs },
      },
    },
  };
}

test('equality is allowed and the larger of both margins wins', () => {
  const stats = { medianMs: 5, madMs: 0.5 };
  assert.equal(change(6.5, stats, 1).warning, false);
  assert.equal(change(6.50001, stats, 1).warning, true);
  assert.equal(change(6.8, stats, 2).warning, false);
  assert.equal(change(6, { medianMs: 5, madMs: 0 }, 1).warning, false);
  assert.equal(change(6.1, { medianMs: 5, madMs: 0 }, 1).warning, true);
});
test('zero reference and absent agreement are explicit', () => {
  assert.equal(change(2, { medianMs: 0, madMs: 0 }, 1).deltaPercent, null);
  assert.equal(change(4, { medianMs: 5, madMs: 0 }, 1).deltaPercent, -20);
  assert.equal(
    compare(reference, candidate(), { profile: null, offers: null }).status,
    'observed',
  );
});
test('one known shift warns only for the affected stream', () => {
  const record = candidate();
  assert.equal(compare(reference, record, limits).status, 'pass');
  record.result.streams.offers.p95Ms += 3;
  const result = compare(reference, record, limits);
  assert.equal(result.status, 'warning');
  assert.equal(result.offers.warning, true);
  assert.equal(result.profile.warning, false);
});
test('exclude reused, incomplete, pilot and incompatible evidence', () => {
  const record = candidate();
  for (const field of ['tests', 'workload', 'application', 'environment']) {
    assert.equal(
      compare(reference, { ...record, [field]: {} }, limits).status,
      'incomparable',
    );
  }
  assert.equal(
    compare(reference, { ...record, status: 'pilot' }, limits).status,
    'invalid',
  );
  assert.equal(
    compare(reference, { ...record, run: reference.runs[0].run }, limits)
      .status,
    'invalid',
  );
  record.result.streams.profile.p95Ms = null;
  assert.throws(() => compare(reference, record, limits), /Invalid latency/);
});
