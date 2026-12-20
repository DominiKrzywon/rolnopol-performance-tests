import { check, sleep } from 'k6';
import http from 'k6/http';
import type { Options } from 'k6/options';

// PERF-001
export const options: Options = {
  vus: 1,
  iterations: 5,
  maxRedirects: 0,
  thresholds: {
    checks: ['rate==1'],
    http_req_failed: ['rate==0'],
    iterations: ['count==5'],
  },
};

export default function () {
  const response = http.get('http://rolnopol:3000/api/v1/healthcheck', {
    timeout: '5s',
  });
  check(response, {
    'HTTP 200': (res) => res.status === 200,
    'application is healthy': (res) => {
      try {
        return (
          res.json('success') === true && res.json('data.status') === 'healthy'
        );
      } catch {
        return false;
      }
    },
  });
  sleep(1);
}

export function handleSummary(data: unknown) {
  return { '/results/summary.json': JSON.stringify(data, null, 2) };
}
