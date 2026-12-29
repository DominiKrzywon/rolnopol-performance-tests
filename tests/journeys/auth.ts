import { check, group } from 'k6';
import { registerUser, loginUser, type Credentials } from '../api/auth.api.ts';
import { createAccount } from '../support/accounts.ts';
import { jsonField } from '../support/json.ts';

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

export function signIn(account: Credentials) {
  return group('PERF-002 | Sign in', () => {
    const response = loginUser(account);
    const token = jsonField(response, 'data.token');

    const valid = check(response, {
      'login: status is 200': (r) => r.status === 200,
      'login: session token issued': () =>
        typeof token === 'string' && token.trim().length > 0,
    });

    if (valid && typeof token === 'string') return token;
  });
}

export function requireSignIn(account: Credentials) {
  const token = signIn(account);

  if (!token) throw new Error('Required sign-in failed');
  return token;
}
