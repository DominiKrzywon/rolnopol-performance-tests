import type { Options } from 'k6/options';

export const profile = __ENV.BREAKPOINT_PROFILE ?? '';
if (!/^(pilot|[3456](-recovery)?)$/.test(profile))
  throw new Error('Invalid breakpoint profile');
const pilot = profile === 'pilot';
export const rate = pilot ? 6 : Number(profile[0]);
export const seconds = pilot ? 40 : 200;
export const recovery = pilot || profile.endsWith('-recovery');
export const pairs = 8;
export const target = (rate * seconds) / 20;
export const total = target + (recovery ? (3 * seconds) / 20 : 0);

function phase(starts: number, offset: number) {
  return {
    executor: 'constant-arrival-rate' as const,
    rate: starts,
    timeUnit: '20s',
    startTime: offset + 's',
    duration: seconds * 1000 - 100 + 'ms',
    preAllocatedVUs: pairs,
    maxVUs: pairs,
    gracefulStop: '35s',
  };
}
export const options: Options = {
  scenarios: {
    demand: phase(rate, 0),
    ...(recovery ? { recovery: phase(3, seconds + 35) } : {}),
  },
  setupTimeout: '3m',
  teardownTimeout: '1m',
  maxRedirects: 0,
  thresholds: {
    checks: ['rate==1'],
    http_req_failed: ['rate==0'],
    dropped_iterations: ['count==0'],
    iterations: ['count==' + total],
    successful_transfers: ['count==' + total],
    'http_reqs{operation:fundAccount}': ['count==' + pairs],
    'http_reqs{operation:transfer}': ['count==' + total],
    'http_reqs{operation:financialAccount}': ['count==' + 4 * pairs],
  },
  summaryTrendStats: ['min', 'med', 'p(95)', 'p(99)', 'max', 'count'],
};
