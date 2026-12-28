import { sleep } from 'k6';
import { registerAccounts } from '../journeys/auth.ts';
import { browse } from '../journeys/browsing.ts';
import { jsonSummary } from '../support/summary.ts';
import { pauseSeconds, peak, tagPhase } from './options.ts';
export { stressOptions as options } from './options.ts';

export function setup() {
  return registerAccounts(peak);
}

export default function (accounts: ReturnType<typeof setup>) {
  tagPhase('stress');
  browse(accounts);
  sleep(pauseSeconds);
}

export function handleSummary(data: object) {
  return jsonSummary('stress', data);
}
