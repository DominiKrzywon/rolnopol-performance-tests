import { check, sleep } from 'k6';
import http, { type Response } from 'k6/http';
import type { Options } from 'k6/options';

const base = 'http://rolnopol:3000/api/v1';
const users = 4;
const rounds = 5;
const reads = users * rounds;

export const options: Options = {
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
    checks: ['rate==1'],
    http_req_failed: ['rate==0'],
    iterations: [`count==${reads}`],
    'http_reqs{operation:login}': [`count==${users}`],
    'http_reqs{operation:profile}': [`count==${reads}`],
    'http_reqs{operation:offers}': [`count==${reads}`],
  },
};

function field(response: Response, path: string) {
  try {
    return response.json(path);
  } catch {
    return undefined;
  }
}

function post(operation: 'register' | 'login', payload: object) {
  return http.post(`${base}/${operation}`, JSON.stringify(payload), {
    headers: { 'Content-Type': 'application/json' },
    tags: { operation },
    timeout: '5s',
  });
}

export function setup() {
  return Array.from({ length: users }, (_, index) => {
    const credentials = {
      email: `perf${index + 1}@example.com`,
      password: 'LocalTest42!',
    };
    const response = post('register', {
      ...credentials,
      displayedName: `Farmer${index + 1}`,
    });
    if (
      !check(response, {
        'account created': (r) =>
          r.status === 201 && field(r, 'success') === true,
      })
    ) {
      throw new Error(
        `Registration failed for account ${index + 1} (HTTP ${response.status})`,
      );
    }
    return credentials;
  });
}

// Each VU has its own module scope. Cookies reset between iterations.
let token: string | undefined;

export default function (accounts: ReturnType<typeof setup>) {
  const account = accounts[__VU - 1];
  if (__ITER === 0) {
    // PERF-002
    const login = post('login', account);
    const value = field(login, 'data.token');
    check(login, {
      'login succeeded': (r) =>
        r.status === 200 && field(r, 'success') === true,
      'session token issued': () =>
        typeof value === 'string' && value.length > 0,
    });
    if (typeof value === 'string' && value.length > 0) token = value;
  }
  if (!token) return;
  const headers = { Authorization: `Bearer ${token}` };

  // PERF-003
  const profile = http.get(`${base}/users/profile`, {
    headers,
    tags: { operation: 'profile' },
    timeout: '5s',
  });
  check(profile, {
    'profile loaded': (r) => r.status === 200 && field(r, 'success') === true,
    'profile belongs to this user': (r) =>
      field(r, 'data.email') === account.email,
  });

  // PERF-004
  const offers = http.get(`${base}/marketplace/offers`, {
    headers,
    tags: { operation: 'offers' },
    timeout: '5s',
  });
  check(offers, {
    'marketplace loaded': (r) =>
      r.status === 200 && field(r, 'success') === true,
    'offer count matches list': (r) => {
      const list = field(r, 'data.offers');
      return Array.isArray(list) && list.length === field(r, 'data.total');
    },
  });
  sleep(1);
}

export function handleSummary(data: unknown) {
  return { '/results/session.json': JSON.stringify(data, null, 2) };
}
