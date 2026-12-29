import assert from 'node:assert/strict';
import test from 'node:test';
import {
  change,
  compare,
  loadReference,
  summarizeComparisons,
} from './compare-baseline.mjs';
import validation from '../docs/reports/baseline-validation.json' with { type: 'json' };

const { reference, policy } = loadReference();
const limits = policy.minimumMs;

test('published holdouts reproduce the reviewed rule and totals', () => {
  assert.deepEqual(validation.policy, policy);
  assert.equal(validation.runs.length, 3);

  const all = [...reference.runs, ...validation.runs];

  for (const key of ['run', 'artifacts']) {
    assert.equal(new Set(all.map((r) => r[key])).size, all.length);
  }

  for (const row of validation.runs) {
    const input = candidate();
    Object.assign(input, {
      run: row.run,
      session: row.session,
      order: row.order,
    });
    input.result.artifacts = row.artifacts;

    for (const name of ['profile', 'offers'])
      input.result.streams[name].p95Ms = row[name].p95Ms;

    assert.deepEqual(compare(reference, input, limits), row);
  }

  assert.deepEqual(summarizeComparisons(validation.runs), validation.summary);
});

test('two stream warnings count once per run and exclude unevaluated evidence', () => {
  const record = candidate();

  for (const stream of Object.values(record.result.streams)) stream.p95Ms += 10;

  assert.deepEqual(
    summarizeComparisons([
      compare(reference, record, limits),
      { status: 'invalid' },
      { status: 'incomparable' },
      { status: 'observed' },
    ]),
    {
      evaluated: 1,
      warnedRuns: 1,
      warningsByStream: { profile: 1, offers: 1 },
    },
  );
});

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
