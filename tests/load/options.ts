import type { Options } from 'k6/options';

export const users = 2;
export const pauseSeconds = 3;

export const arrivalOptions: Options = {
  maxRedirects: 0,
  scenarios: {
    browsing: {
      executor: 'constant-arrival-rate',
      rate: 2,
      timeUnit: '3s',
      duration: '1m',
      preAllocatedVUs: users,
      maxVUs: users,
      gracefulStop: '15s',
    },
  },
  thresholds: {
    checks: ['rate==1'],
    http_req_failed: ['rate==0'],
    dropped_iterations: ['count==0'],
    'http_reqs{operation:login}': ['count>0', `count<=${users}`],
    'http_reqs{operation:profile}': ['count>0'],
    'http_reqs{operation:offers}': ['count>0'],
    'http_reqs{operation:financialAccount}': ['count>0'],
  },
};

export const browsingOptions: Options = {
  maxRedirects: 0,
  scenarios: {
    browsing: {
      executor: 'constant-vus',
      vus: users,
      duration: '1m',
      gracefulStop: '15s',
    },
  },
  thresholds: {
    checks: ['rate==1'],
    http_req_failed: ['rate==0'],
    'http_reqs{operation:login}': [`count==${users}`],
    'http_reqs{operation:profile}': ['count>0'],
    'http_reqs{operation:offers}': ['count>0'],
    'http_reqs{operation:financialAccount}': ['count>0'],
  },
};
