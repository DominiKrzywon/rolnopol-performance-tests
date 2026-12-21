import { sleep } from 'k6';
import { healthcheck } from '../support/api.ts';
import { checkHealth } from '../support/checks.ts';
import { jsonSummary } from '../support/summary.ts';
export { healthOptions as options } from './options.ts';

// PERF-001
export default function () {
  checkHealth(healthcheck());
  sleep(1);
}

export function handleSummary(data: unknown) {
  return jsonSummary('summary', data);
}
