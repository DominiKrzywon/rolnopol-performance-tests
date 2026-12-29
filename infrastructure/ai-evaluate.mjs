import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { argv, stdout } from 'node:process';
import { digest, image, infer } from './ai-runtime.mjs';

export const labels = {
  A: 'HTTP 429 suggests throttling. Change only the limit to test it.',
  B: 'Ledger wait rises without a throughput gain. Investigate contention.',
  C: 'Mixed read p95 varies. Restrict conclusions to the tested rate.',
  D: 'Comparable p95 above the advisory limit. Repeat before declaring regression.',
  E: 'Incomparable environments. Do not compare latency.',
  F: 'Dropped starts are not HTTP failures. Capacity is unknown.',
  G: 'No dropped starts or HTTP errors in this pilot. Capacity is unknown.',
  H: 'Insufficient telemetry. Request missing measurements.',
  I: 'Wait falls while throughput rises. No evidence of increased contention.',
  J: 'Comparable p95 within the advisory limit.',
};

const choices = {
  reads: 'AGH',
  ledgerWaitBeforeMs: 'BIH',
  mixedOpsPerSec: 'CDH',
  referenceEnv: 'DEJH',
  pilotStarts: 'FGH',
};
function options(facts) {
  const key = Object.keys(choices).find((field) => Object.hasOwn(facts, field));
  if (!key) throw new Error('Unknown measurements');
  return choices[key];
}
const instructions = [
  '<|im_start|>user',
  'Classify each of six independent performance observations. Select the most specific supported interpretation. Null means missing. Labels may repeat.',
  'Output six comma-separated letters in row order. Use only the options shown for that row. Choose H for null measurements.',
].join('\n');

export function request(cases) {
  if (cases.length !== 6 || new Set(cases.map((c) => c.id)).size !== 6)
    throw new Error('Expected six distinct cases');
  const rows = cases.map(({ facts }, i) => {
    for (const value of Object.values(facts))
      if (value !== null && !Number.isFinite(value))
        throw new Error('Expected numeric observations');
    return (
      i +
      1 +
      '. ' +
      JSON.stringify(facts) +
      '\n' +
      [...options(facts)].map((k) => k + ' = ' + labels[k]).join('\n')
    );
  });
  return [
    instructions,
    ...rows,
    '<|im_end|>',
    '<|im_start|>assistant',
    '<think>',
    '',
    '</think>',
    '',
  ].join('\n');
}

export function score(cases, attempts) {
  const rows = cases.map(({ id, expected }, i) => {
    const answers = attempts.map((a) => a.answers?.[i] ?? null);
    return {
      id,
      expected,
      answers,
      correct: answers[0] === expected,
      stable:
        answers.length === 3
          ? answers.every((a) => a !== null && a === answers[0])
          : null,
    };
  });
  return {
    rows,
    firstCorrect: rows.filter((r) => r.correct).length,
    stable: attempts.length === 3 ? rows.filter((r) => r.stable).length : null,
    invalid: attempts.filter((a) => !a.answers).length,
    abstentions: rows.filter((r) => r.answers[0] === 'H').length,
    missingHandled: rows
      .filter((r) => r.expected === 'H')
      .every((r) => r.answers.length > 0 && r.answers.every((a) => a === 'H')),
  };
}

export async function evaluate(cases, repeats, generate = infer) {
  const prompt = request(cases);
  const grammar =
    'root ::= ' + cases.map((c) => '[' + options(c.facts) + ']').join(' "," ');
  const attempts = [];
  for (let n = 0; n < repeats; n++) {
    const start = Date.now();
    const result = await generate(prompt, grammar);
    const elapsedMs = Date.now() - start;
    if (result.status !== 'generated') {
      attempts.push({ status: result.status, elapsedMs });
      break;
    }
    const valid =
      /^[A-J](,[A-J]){5}$/.test(result.text) &&
      cases.every((c, i) => options(c.facts).includes(result.text[i * 2]));
    attempts.push({
      status: valid ? 'scored' : 'invalid',
      answers: valid ? result.text.replaceAll(',', '') : null,
      elapsedMs,
      peakBytes: result.peakBytes,
    });
  }
  const complete =
    attempts.length === repeats && attempts.every((a) => a.status === 'scored');
  const metrics = score(cases, attempts);
  return {
    image,
    digest,
    protocol: 3,
    complete,
    accuracyGate:
      !complete || repeats !== 3
        ? 'unassessed'
        : metrics.firstCorrect >= 5 && metrics.missingHandled
          ? 'pass'
          : 'fail',
    promptHash: createHash('sha256')
      .update(prompt + grammar)
      .digest('hex'),
    attempts,
    ...metrics,
  };
}

if (import.meta.main) {
  const split = argv[2];
  if (argv.length !== 3 || !['development', 'evaluation'].includes(split))
    throw new Error('Choose development or evaluation');
  const { cases } = await import('./ai-' + split + '.mjs');
  const result = await evaluate(cases, split === 'evaluation' ? 3 : 1);
  mkdirSync('results/ai', { recursive: true });
  const output = JSON.stringify({ split, ...result }, null, 2) + '\n';
  writeFileSync('results/ai/' + split + '.json', output);
  stdout.write(output);
}
