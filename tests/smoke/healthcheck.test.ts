import { describe } from '../vendor/k6chai.js';
import { healthcheck } from '../support/api.ts';
import { checkHealth } from '../support/checks.ts';
import { jsonSummary } from '../support/summary.ts';
export { healthOptions as options } from './options.ts';

// PERF-001
export default function () {
  describe('PERF-001 | Check application health', () => {
    checkHealth(healthcheck());
    
  });

}

export function handleSummary(data: unknown) {
  return jsonSummary('summary', data);
}
