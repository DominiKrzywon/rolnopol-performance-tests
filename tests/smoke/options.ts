import type { Options } from 'k6/options';

const required = { checks: ['rate==1'], http_req_failed: ['rate==0'] };
const probes = 5;
export const healthOptions: Options = {
  vus: 1,
  iterations: probes,
  maxRedirects: 0,
  thresholds: { ...required, iterations: [`count==${probes}`] },
};

export const users = 4;
const rounds = 5;
const reads = users * rounds;

export const sessionOptions: Options = {
  maxRedirects: 0,
  scenarios: {
    browsing: {
      executor: 'per-vu-iterations',
      vus: users,
      iterations: rounds,
      maxDuration: '1m',
    },
  },
  thresholds: {
    ...required,
    iterations: [`count==${reads}`],
    'http_reqs{operation:login}': [`count==${users}`],
    'http_reqs{operation:profile}': [`count==${reads}`],
    'http_reqs{operation:offers}': [`count==${reads}`],
    'http_reqs{operation:financialAccount}': [`count==${reads}`],
    'http_reqs{operation:transactionHistory}': [`count==${reads}`],
  },
};
