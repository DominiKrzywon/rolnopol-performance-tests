import { sleep } from 'k6';
import { registerAccounts } from '../journeys/auth.ts';
import { browse } from '../journeys/browsing.ts';
import { jsonSummary } from '../support/summary.ts';
import { pauseSeconds, users } from './options.ts';
export { browsingOptions as options } from './options.ts';

export function setup() {
  return registerAccounts(users);
}

export default function (accounts: ReturnType<typeof setup>) {
  browse(accounts);
  sleep(pauseSeconds);
}

export function handleSummary(data: object) {
  return jsonSummary('browsing', data);
}
