import type { Options } from 'k6/options';

const profiles = {
  smoke: { vus: 1, rounds: 5 },
  small: { vus: 2, rounds: 10 },
  concurrent: { vus: 4, rounds: 10 },
};

export const profile = __ENV.TRANSFER_PROFILE ?? 'smoke';
if (profile !== 'smoke' && profile !== 'small' && profile !== 'concurrent')
  throw new Error('Unknown transfer profile');

export const { vus, rounds } = profiles[profile];
const transfers = vus * rounds;
export const options: Options = {
  maxRedirects: 0,
  scenarios: {
    transfers: {
      executor: 'per-vu-iterations',
      vus,
      iterations: rounds,
      maxDuration: '4m',
    },
  },
  thresholds: {
    checks: ['rate==1'],
    http_req_failed: ['rate==0'],
    iterations: [`count==${transfers}`],
    'http_reqs{operation:register}': [`count==${2 * vus}`],
    'http_reqs{operation:login}': [`count==${3 * vus}`],
    'http_reqs{operation:fundAccount}': [`count==${vus}`],
    'http_reqs{operation:financialAccount}': [`count==${4 * vus}`],
    'http_reqs{operation:transfer}': [`count==${transfers}`],
    'http_req_duration{operation:transfer}': [],
    successful_transfers: [`count==${transfers}`],
  },
};
