import { getHealth } from '../api/health.api.ts';
import { check, group } from 'k6';
import { jsonField } from '../support/json.ts';

// PERF-001

group('PERF-001 | Check application health', () => {
  const response = getHealth();

  check(response, {
    'HTTP status': (r) => r.status === 200,
    'healthy data': (r) => jsonField(r, 'data.status') === 'healthy',
  });
});
