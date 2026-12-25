import type { Options } from 'k6/options';

const profiles = {
  smoke: { vus: 1, rounds: 3 },
  small: { vus: 2, rounds: 5 },
  concurrent: { vus: 4, rounds: 5 },
  race: { vus: 1, rounds: 1 },
};
export const profile = __ENV.PURCHASE_PROFILE ?? 'smoke';
if (
  profile !== 'smoke' &&
  profile !== 'small' &&
  profile !== 'concurrent' &&
  profile !== 'race'
)
  throw new Error('Unsupported purchase profile');
export const race = profile === 'race';
export const { vus, rounds } = profiles[profile];
const sales = vus * rounds;
const users = race ? 3 : 2 * vus;
const operation = race ? 'contestedPurchase' : 'purchase';
export const options: Options = {
  maxRedirects: 0,
  setupTimeout: '2m',
  scenarios: {
    purchases: {
      executor: 'per-vu-iterations',
      vus,
      iterations: rounds,
      maxDuration: '3m',
    },
  },
  thresholds: {
    checks: ['rate==1'],
    http_req_failed: ['rate==0'],
    iterations: [`count==${sales}`],
    [`http_reqs{operation:${operation}}`]: [`count==${race ? 2 : sales}`],
    [`http_req_duration{operation:${operation},status:200}`]: [],
    'http_reqs{operation:financialAccount}': [`count==${2 * users}`],
    'http_reqs{operation:fields}': [`count==${users}`],
    'http_reqs{operation:fundAccount}': [`count==${race ? 2 : vus}`],
    successful_purchases: [`count==${sales}`],
    ...(race
      ? {
          'http_req_duration{operation:contestedPurchase,status:404}': [],
          'http_reqs{operation:contestedPurchase,status:404}': ['count==1'],
          purchase_overlap_lower_ms: ['min>0'],
        }
      : {}),
  },
};
