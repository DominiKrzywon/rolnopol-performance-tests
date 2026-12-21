import { sleep } from 'k6';
import { registerAccounts } from '../support/accounts.ts';
import { post, get } from '../support/api.ts';
import { checkLogin, checkProfile, checkOffers } from '../support/checks.ts';
import { jsonSummary } from '../support/summary.ts';
import { users } from './options.ts';
export { sessionOptions as options } from './options.ts';

export function setup() {
  return registerAccounts(users);
}

// Each VU has its own module scope. Cookies reset between iterations.
let token: string | undefined;

export default function (accounts: ReturnType<typeof setup>) {
  const account = accounts[__VU - 1];
  if (__ITER === 0) {
    // PERF-002
    token = checkLogin(post('login', account));
  }
  if (!token) return;

  // PERF-003
  checkProfile(get('profile', token), account.email);
  // PERF-004
  checkOffers(get('offers', token));
  sleep(1);
}

export function handleSummary(data: unknown) {
  return jsonSummary('session', data);
}
