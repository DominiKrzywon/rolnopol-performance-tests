import { check, group } from 'k6';
import { browse, registerAccounts } from '../journeys/browsing.ts';
import { getTransactionHistory } from '../api/financial.api.ts';
import { jsonField } from '../support/json.ts';
import { jsonSummary } from '../support/summary.ts';
import { users } from './options.ts';
export { sessionOptions as options } from './options.ts';

export function setup() {
  return registerAccounts(users);
}

export default function (accounts: ReturnType<typeof setup>) {
  const token = browse(accounts);
  if (!token) return;

  group('PERF-006 | Read transaction history', () => {
    const response = getTransactionHistory(token);
    check(response, {
      'history: status is 200': (r) => r.status === 200,
      'history: transactions is an array': (r) =>
        Array.isArray(jsonField(r, 'data.transactions')),
    });
  });
}

export function handleSummary(data: unknown) {
  return jsonSummary('session', data);
}
