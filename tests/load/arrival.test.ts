import { registerAccounts } from '../journeys/auth.ts';
import { jsonSummary } from '../support/summary.ts';
import { users } from './options.ts';
export { arrivalOptions as options } from './options.ts';
export { browse as default } from '../journeys/browsing.ts';

export function setup() {
  return registerAccounts(users);
}

export function handleSummary(data: object) {
  return jsonSummary('arrival', data);
}
