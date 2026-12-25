import { check, group } from 'k6';
import { loginUser } from '../api/auth.api.ts';
import { fundAccount, getFinancialAccount } from '../api/financial.api.ts';
import { jsonField } from '../support/json.ts';

export function signIn(account: Parameters<typeof loginUser>[0]) {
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

export function readAccount(
  token: string,
  expected: number,
  role: 'sender' | 'recipient' | 'buyer' | 'seller',
) {
  return group(`PERF-005 | Verify ${role} account`, () => {
    const response = getFinancialAccount(token);
    const id = jsonField(response, 'data.account.userId');
    const valid = check(response, {
      'account: status is 200': (r) => r.status === 200,
      'account: balance matches expected amount': (r) =>
        jsonField(r, 'data.account.balance') === expected,
      'account: user ID is valid': () =>
        typeof id === 'number' && Number.isSafeInteger(id) && id > 0,
    });
    if (valid && typeof id === 'number') return id;
  });
}

export function fundUser(sender: string, budget: number) {
  return group('Setup | Fund account', () => {
    const response = fundAccount(sender, budget);
    return check(response, {
      'funding: status is 201': (r) => r.status === 201,
      'funding: amount matches budget': (r) =>
        jsonField(r, 'data.transaction.amount') === budget,
    });
  });
}
