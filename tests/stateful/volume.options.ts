import type { Options } from 'k6/options';

export const historySize = Number(__ENV.VOLUME_PROFILE);
if (![10, 100, 1000, 5000].includes(historySize))
  throw new Error('Invalid volume');
export const rounds = 30;
const expected = [`count==${rounds}`];
export const options: Options = {
  vus: 1,
  iterations: rounds,
  duration: '2m',
  maxRedirects: 0,
  thresholds: {
    checks: ['rate==1'],
    http_req_failed: ['rate==0'],
    iterations: expected,
    successful_transfers: expected,
    http_reqs: [`count==${3 * rounds + 9}`],
    'http_reqs{operation:transfer}': expected,
    'http_reqs{operation:transactionHistory}': [`count==${rounds + 1}`],
    'http_reqs{operation:financialAccount}': [`count==${rounds + 4}`],
    'http_req_duration{operation:transfer}': [],
    'http_req_duration{operation:financialAccount,group:::PERF-005 | Measure account}':
      [],
    'http_req_duration{operation:transactionHistory,group:::PERF-006 | Measure page}':
      [],
  },
};
