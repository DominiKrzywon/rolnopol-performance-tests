import { check, group, sleep } from 'k6';
import { getHealth } from '../api/health.api.ts';
import { jsonField } from '../support/json.ts';
import { jsonSummary } from '../support/summary.ts';
export { healthOptions as options } from './options.ts';

// PERF-001
export default function () {
  group('PERF-001 | Check application health', () => {
    const response = getHealth();

    check(response, {
      'HTTP status': (r) => r.status === 200,
      'healthy data': (r) => jsonField(r, 'data.status') === 'healthy',
    });
  });
  sleep(1);
}

export function handleSummary(data: unknown) {
  return jsonSummary('summary', data);
}
