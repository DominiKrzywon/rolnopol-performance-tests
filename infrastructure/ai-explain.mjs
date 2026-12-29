import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { argv, stdout } from 'node:process';
import { isDeepStrictEqual } from 'node:util';
import { prepare, report } from './ai-prepare.mjs';
import { digest, image, infer } from './ai-runtime.mjs';

const choices = [
  {
    finding: 'rejections',
    evidence: ['A.http429', 'A.limit'],
    hypothesis: 'throttling',
    missing: 'control',
    experiment: 'change-limit',
  },
  {
    finding: 'fewer-rejections',
    evidence: ['A.http429', 'B.http429', 'A.limit', 'B.limit'],
    hypothesis: 'throttling',
    missing: 'capacity-ceiling',
    experiment: 'repeat-pair',
  },
  {
    finding: 'no-rejections',
    evidence: ['A.http429', 'A.reads'],
    hypothesis: 'none',
    missing: 'capacity-ceiling',
    experiment: 'repeat-profile',
  },
  {
    finding: 'insufficient',
    evidence: [],
    hypothesis: 'unknown',
    missing: 'comparable-data',
    experiment: 'review-evidence',
  },
];
const unchanged = {
  finding: 'unchanged-rejections',
  evidence: ['A.http429', 'B.http429', 'A.limit', 'B.limit'],
  hypothesis: 'unknown',
  missing: 'other-factors',
  experiment: 'review-evidence',
};

function metrics(data) {
  return Object.fromEntries(data.facts.map((f) => [f.id, f.value]));
}

function summary(decision, a, b) {
  switch (decision.finding) {
    case 'rejections':
      return `At peak, ${a.http429} of ${a.reads} reads returned HTTP 429. Test throttling by changing only the API limit and repeating the workload.`;
    case 'fewer-rejections':
      return `With ${a.reads} peak reads each, HTTP 429 responses fell from ${a.http429} to ${b.http429} as the limit rose from ${a.limit} to ${b.limit} requests per 30 s. This supports throttling. Repeat the pair to check consistency. Maximum capacity remains unknown.`;
    case 'no-rejections':
      return `No HTTP 429 responses among ${a.reads} peak reads. Repeat this profile to check consistency. Maximum capacity remains unknown.`;
    case 'insufficient':
      return 'The assistant abstained. Review comparability and missing evidence.';
    case 'unchanged-rejections':
      return 'The rejection count stayed unchanged. Review other possible factors.';
  }
}

function supported(choice, a, b) {
  switch (choice.finding) {
    case 'rejections':
      return !b && a.http429 > 0;
    case 'fewer-rejections':
      return (
        b && a.http429 > b.http429 && a.limit < b.limit && a.reads === b.reads
      );
    case 'no-rejections':
      return !b && a.http429 === 0 && a.reads > 0;
    case 'insufficient':
      return true;
    case 'unchanged-rejections':
      return b && a.http429 === b.http429 && a.reads === b.reads;
  }
}

export async function explain(runs, generate = infer) {
  const [A, B] = runs.map(metrics);
  const options = B ? [unchanged, choices[1], choices[3]] : choices;
  const grammar =
    'root ::= ' +
    options.map((c) => JSON.stringify(JSON.stringify(c))).join(' | ');
  const prompt = [
    '<|im_start|>user',
    'Classify peak read responses. limit is requests per 30 s. Compare A to B only if both exist. HTTP 429 means too many requests. Avoid claims about maximum capacity.',
    B
      ? [
          'Peak HTTP 429 responses (lower means fewer rejections):',
          'A before: ' +
            A.http429 +
            ' rejected out of ' +
            A.reads +
            ' reads at limit ' +
            A.limit,
          'B after: ' +
            B.http429 +
            ' rejected out of ' +
            B.reads +
            ' reads at limit ' +
            B.limit,
        ].join('\n')
      : 'Data: ' + JSON.stringify({ A, B }),
    'Return exactly one best matching JSON object, without commentary:',
    ...options.map((c) => JSON.stringify(c)),
    ...(B
      ? [
          'Compare HTTP 429 counts for A and B. Did rejections stay unchanged or decrease? Abstain if incomparable.',
        ]
      : []),
    '<|im_end|>',
    '<|im_start|>assistant',
    '<think>',
    '',
    '</think>',
    '',
  ].join('\n');
  const result = await generate(prompt, grammar);
  if (result.status !== 'generated') return result;
  const { peakBytes } = result;
  let parsed;
  try {
    parsed = JSON.parse(result.text);
  } catch {
    return { status: 'invalid-json', peakBytes };
  }
  const decision = options.find((c) => isDeepStrictEqual(c, parsed));
  if (!decision || !supported(decision, A, B))
    return {
      status: 'unsupported',
      peakBytes,
      rejectedFinding: decision?.finding,
    };
  return {
    status: 'accepted',
    peakBytes,
    decision,
    summary: summary(decision, A, B),
  };
}

if (import.meta.main) {
  const ids = argv.slice(2);
  if (
    ids.length !== 1 &&
    ids.join(' ') !== 'spike-1798197334735 capacity-1798197613354'
  )
    throw new Error(
      'Provide one reviewed ID or the spike followed by its control',
    );
  const runs = ids.map((id) => prepare(id));
  for (const run of runs) stdout.write(report(run));
  const start = Date.now();
  const result = await explain(runs);
  const record = {
    ids,
    image,
    digest,
    promptVersion: ids.length === 2 ? 4 : 1,
    settings: {
      threads: 2,
      context: 2048,
      maxTokens: 96,
      temperature: 0,
      seed: 14,
      memoryGiB: 4,
    },
    elapsedMs: Date.now() - start,
    ...result,
  };
  const dir = join('results', 'ai', ids.length === 2 ? 'pair' : ids[0]);
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    join(dir, 'analysis.json'),
    JSON.stringify(record, null, 2) + '\n',
  );
  stdout.write(JSON.stringify(record, null, 2) + '\n');
}
