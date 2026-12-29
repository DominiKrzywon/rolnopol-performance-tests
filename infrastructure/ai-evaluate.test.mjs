import assert from 'node:assert/strict';
import test from 'node:test';
import { cases as dev } from './ai-development.mjs';
import { cases } from './ai-evaluation.mjs';
import { evaluate, request, score } from './ai-evaluate.mjs';
import { compare } from './compare-baseline.mjs';

test('a numeric prompt excludes case metadata and the answer key', () => {
  const prompt = request(cases);
  const modified = cases.map((row, i) => ({
    ...row,
    expected: 'secret',
    id: 'private' + i,
    notes: 'fake-token',
  }));
  assert.equal(request(modified), prompt);
  assert.doesNotMatch(prompt, /secret|private|fake-token|expected|E[1-6]/);
  assert.throws(() => request([...cases.slice(1), cases[1]]), /distinct/);
  assert.throws(
    () =>
      request([
        { ...cases[0], facts: { reads: 'fake-token' } },
        ...cases.slice(1),
      ]),
    /numeric/,
  );
});

test('the synthetic environment mismatch uses the project comparison policy', () => {
  const { referenceEnv, observedEnv } = cases[1].facts;
  const result = compare(
    { runs: [], environment: { id: referenceEnv } },
    {
      status: 'valid',
      run: 'synthetic',
      environment: { id: observedEnv },
      result: {},
    },
    {},
  );
  assert.equal(result.status, 'incomparable');
  assert.deepEqual(result.differences, ['environment']);
  assert.equal(cases[1].expected, 'E');
  assert.equal(dev[3].expected, 'D');
});

test('first decisions, false abstentions and repeat agreement are distinct', () => {
  const attempts = [
    { answers: 'FEHIAH' },
    { answers: 'FEHIAH' },
    { answers: 'FEAIAH' },
  ];
  const result = score(cases, attempts);
  assert.equal(result.firstCorrect, 5);
  assert.equal(result.stable, 5);
  assert.equal(result.abstentions, 2);
  assert.equal(result.missingHandled, false);
  assert.equal(result.rows[5].stable, true);
  assert.equal(result.rows[5].correct, false);
});

test('the frozen development protocol runs one request at a time', async () => {
  let active = 0;
  const result = await evaluate(dev, 3, async () => {
    assert.equal(active++, 0);
    await Promise.resolve();
    active--;
    return { status: 'generated', text: 'A,B,C,D,G,H', peakBytes: 123 };
  });
  assert.equal(
    result.promptHash,
    '479140add61c876bc8e24bc2c7551d63f6c08931b359f76e857900b9bb133dc7',
  );
  assert.equal(result.firstCorrect, 6);
  assert.equal(result.stable, 6);
  assert.equal(result.complete, true);
  assert.equal(result.accuracyGate, 'pass');
});

test('the frozen synthetic pilot fails despite unanimous repeats', async () => {
  const result = await evaluate(cases, 3, () => ({
    status: 'generated',
    text: 'H,H,G,H,A,H',
  }));
  assert.equal(
    result.promptHash,
    'ade5ef157ec1cfbb0f7d963da36652129fec825b4a29e115da8ef7ba0b7d5e93',
  );
  assert.equal(result.stable, 6);
  assert.equal(result.firstCorrect, 1);
  assert.equal(result.accuracyGate, 'fail');
});

test('invalid batches score no points, pressure stops further inference', async () => {
  const responses = [
    { status: 'generated', text: 'fake-token' },
    { status: 'host-pressure' },
  ];
  const result = await evaluate(cases, 3, () => responses.shift());
  assert.equal(result.attempts.length, 2);
  assert.equal(result.complete, false);
  assert.equal(result.invalid, 2);
  assert.equal(result.firstCorrect, 0);
  assert.equal(result.stable, null);
  assert.equal(result.missingHandled, false);
  assert.doesNotMatch(JSON.stringify(result), /fake-token/);
});
