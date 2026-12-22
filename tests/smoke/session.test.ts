import { check, group } from 'k6';
import { registerUser, loginUser } from '../api/auth.api.ts';
import { getProfile } from '../api/users.api.ts';
import { getMarketplaceOffers } from '../api/marketplace.api.ts';
import { createAccount } from '../support/accounts.ts';
import { jsonField } from '../support/json.ts';
import { jsonSummary } from '../support/summary.ts';
import { users } from './options.ts';
import { getFinancialAccount } from '../api/financial.api.ts';
export { sessionOptions as options } from './options.ts';

export function setup() {
  return registerAccounts(users);
}

export function registerAccounts(count: number) {
  return Array.from({ length: count }, (_, index) => {
    const account = createAccount(index);
    const created = group('Setup | Register account', () => {
      const response = registerUser(account);

      return check(response, {
        'registration: status is 201': (r) => r.status === 201,
        'registration: account created': (r) =>
          jsonField(r, 'success') === true,
      });
    });
    if (!created)
      throw new Error(`Registration failed for account ${index + 1}`);
    return account;
  });
}

// Each VU keeps its own token across iterations.
let token: string | undefined;

export default function (accounts: ReturnType<typeof setup>) {
  const account = accounts[__VU - 1];
  if (__ITER === 0) {
    group('PERF-002 | Sign in', () => {
      const response = loginUser(account);
      const value = jsonField(response, 'data.token');

      const authenticated = check(response, {
        'login: status is 200': (r) => r.status === 200,
        'login: session token issued': () =>
          typeof value === 'string' && value.trim().length > 0,
      });
      if (authenticated && typeof value === 'string') token = value;
    });
  }

  const sessionToken = token;
  if (!sessionToken) return;

  group('PERF-003 | Read own profile', () => {
    const response = getProfile(sessionToken);

    check(response, {
      'profile: status is 200': (r) => r.status === 200,
      'profile: email is correct': (r) =>
        jsonField(r, 'data.email') === account.email,
    });
  });

  group('PERF-004 | Browse marketplace offers', () => {
    const response = getMarketplaceOffers(sessionToken);

    check(response, {
      'marketplace: status is 200': (r) => r.status === 200,
      'marketplace: offers is an array': (r) =>
        Array.isArray(jsonField(r, 'data.offers')),
    });
  });

  group('PERF-005 | Read financial account', () => {
    const response = getFinancialAccount(sessionToken);

    check(response, {
      'financial: status is 200': (r) => r.status === 200,
      'financial: balance is a valid number': (r) =>
        Number.isFinite(jsonField(r, 'data.account.balance')),
    });
  });
}

export function handleSummary(data: unknown) {
  return jsonSummary('session', data);
}
