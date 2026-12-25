import { sleep } from 'k6';
import { browse, registerAccounts } from '../journeys/browsing.ts';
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

export function handleSummary(data: unknown) {
  return jsonSummary('stress', data);
}
