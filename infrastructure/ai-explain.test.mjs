import test from 'node:test';
import assert from 'node:assert/strict';
import { explain } from './ai-explain.mjs';
import { dockerArgs, saturated } from './ai-runtime.mjs';

function run(limit, http429) {
  return {
    runId: 'private-id',
    provenance: 'fake-token',
    facts: [
      { id: 'reads', value: 480 },
      { id: 'limit', value: limit },
      { id: 'http429', value: http429 },
    ],
  };
}

const spike = run(100, 280);
const control = run(300, 0);
const decision = {
  finding: 'rejections',
  evidence: ['A.http429', 'A.limit'],
  hypothesis: 'throttling',
  missing: 'control',
  experiment: 'change-limit',
};
function output(data) {
  return { status: 'generated', text: JSON.stringify(data), peakBytes: 100 };
}

test('the prompt excludes provenance and the validator checks the cited run', async () => {
  const result = await explain([spike], (prompt) => {
    assert.doesNotMatch(prompt, /private-id|fake-token/);
    return output(decision);
  });

  assert.deepEqual(result.decision, decision);
  assert.equal(
    (await explain([control], () => output(decision))).status,
    'unsupported',
  );
  assert.equal(
    (await explain([spike, control], () => output(decision))).status,
    'unsupported',
  );
});

test('reject invented references, extra text and broken JSON without echoing model output', async () => {
  for (const response of [
    output({ ...decision, evidence: ['B.secret'] }),
    output({ ...decision, text: 'fake-token' }),
    { status: 'generated', text: 'fake-token' },
  ]) {
    const result = await explain([spike], () => response);
    assert.ok(['invalid-json', 'unsupported'].includes(result.status));
    assert.doesNotMatch(JSON.stringify(result), /fake-token|secret/);
  }
  for (const status of [
    'timeout',
    'skipped-model',
    'host-pressure',
    'isolation-or-runtime-failure',
  ])
    assert.deepEqual(await explain([spike], () => ({ status })), { status });
});

test('a pair must cite both limits and rejection counts and agree with the change', async () => {
  const pair = {
    finding: 'fewer-rejections',
    evidence: ['A.http429', 'B.http429', 'A.limit', 'B.limit'],
    hypothesis: 'throttling',
    missing: 'capacity-ceiling',
    experiment: 'repeat-pair',
  };
  const result = await explain([spike, control], () => output(pair));
  assert.equal(result.status, 'accepted');
  assert.match(result.summary, /280 to 0/);
  assert.equal(
    (await explain([spike, run(300, 280)], () => output(pair))).status,
    'unsupported',
  );
});

test('local runtime bounds resources and mounts a single read-only file', () => {
  const args = dockerArgs('weights', 'prompt', 'grammar');
  for (const flag of [
    '--pull=never',
    '--network=none',
    '--memory=4g',
    '--memory-swap=4g',
    '--cpus=2',
    '--cpuset-cpus=0,1',
    '--read-only',
  ])
    assert.ok(args.includes(flag));
  assert.equal(args.filter((x) => x === '--mount').length, 1);
  assert.match(args[args.indexOf('--mount') + 1], /readonly$/);
  assert.equal(args[args.indexOf('-c') + 1], '2048');
  assert.equal(
    saturated({ total: 100, idle: 50 }, { total: 200, idle: 55 }),
    true,
  );
  assert.equal(
    saturated({ total: 100, idle: 50 }, { total: 200, idle: 90 }),
    false,
  );
});
