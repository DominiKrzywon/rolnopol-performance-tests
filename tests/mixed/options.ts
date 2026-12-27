import type { Options } from 'k6/options';

export const profile = __ENV.MIXED_PROFILE ?? '';
const cycles = profile.startsWith('full-') ? 6 : 1;
export const variant = profile.replace(/^full-/, '');
if (!['a', 'b', 'c'].includes(variant)) throw new Error('Choose a, b or c');

const period = 50;
export const seconds = period * cycles;
export const profileOffsetMs = 100;
export const transfers = 5 * cycles;
export const purchases = 2 * cycles;
export const readerCount = 10;
export const warmupVUs = variant === 'a' ? 8 : readerCount;
const warmupSeconds = 16;
const scenarios: NonNullable<Options['scenarios']> = {
  warmup: {
    executor: 'per-vu-iterations',
    exec: 'warmup',
    vus: warmupVUs,
    iterations: 1,
    maxDuration: '15s',
    gracefulStop: '0s',
  },
};
const thresholds: NonNullable<Options['thresholds']> = {
  checks: ['rate==1'],
  'http_reqs{operation:createField}': [`count==${purchases}`],
  'http_reqs{operation:createOffer}': [`count==${purchases}`],
  'http_reqs{scenario:warmup,operation:login}': [`count==${warmupVUs}`],
  http_req_failed: ['rate==0'],
  dropped_iterations: ['count==0'],
  'http_reqs{operation:fundAccount}': ['count==2'],
  'http_reqs{operation:fields}': ['count==2'],
  'http_reqs{operation:register}': [`count==${readerCount + 4}`],
  'http_reqs{operation:transfer}': [
    `count==${variant === 'b' ? transfers : 0}`,
  ],
  'http_reqs{operation:purchase}': [
    `count==${variant === 'b' ? purchases : 0}`,
  ],
};
export const planned: Record<string, number> = {};

// End every stream at the same instant, before a possible extra boundary start.
function stream(
  name: string,
  operation: string,
  count: number,
  offsetMs: number,
  vus: number,
) {
  planned[name] = count;
  scenarios[name] = {
    executor: 'constant-arrival-rate',
    rate: count / cycles,
    timeUnit: period + 's',
    startTime: warmupSeconds * 1000 + offsetMs + 'ms',
    duration: seconds * 1000 - offsetMs + 'ms',
    preAllocatedVUs: vus,
    maxVUs: vus,
    gracefulStop: '35s',
  };
  const filter = `scenario:${name},operation:${operation}`;
  thresholds[`http_reqs{${filter}}`] = [`count==${count}`];
  thresholds[`http_req_duration{${filter},status:200}`] = [];
}
stream('profile', 'profile', 50 * cycles, profileOffsetMs, 2);
stream('offers', 'offers', 20 * cycles, 350, 2);
stream('account', 'financialAccount', 15 * cycles, 600, 2);
stream('history', 'transactionHistory', 8 * cycles, 850, 2);
if (variant === 'b') {
  stream('transfer', 'transfer', transfers, 1000, 1);
  stream('purchase', 'purchase', purchases, 4000, 1);
}
if (variant === 'c') {
  stream('extraTransferSlot', 'profile', transfers, 1000, 1);
  stream('extraPurchaseSlot', 'profile', purchases, 4000, 1);
}
const total = Object.values(planned).reduce((a, b) => a + b, 0);
thresholds.iterations = [`count==${total + warmupVUs}`];
thresholds['http_reqs{operation:financialAccount}'] = [
  `count==${planned.account + 8}`,
];

export const options: Options = {
  scenarios,
  thresholds,
  maxRedirects: 0,
  setupTimeout: '3m',
  teardownTimeout: '1m',
  summaryTrendStats: ['min', 'med', 'p(95)', 'p(99)', 'max', 'count'],
};
