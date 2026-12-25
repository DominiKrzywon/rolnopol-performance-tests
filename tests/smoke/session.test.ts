import {
  browse,
  readTransactionHistory,
  registerAccounts,
} from '../journeys/browsing.ts';
import { jsonSummary } from '../support/summary.ts';
import { users } from './options.ts';
export { sessionOptions as options } from './options.ts';

export function setup() {
  return registerAccounts(users);
}

export default function (accounts: ReturnType<typeof setup>) {
  const token = browse(accounts);
  if (!token) return;

  readTransactionHistory(token);
}

export function handleSummary(data: unknown) {
  return jsonSummary('session', data);
}
