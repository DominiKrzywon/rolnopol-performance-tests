import assert from 'node:assert/strict';
import test from 'node:test';
import { jsonSummary } from '../tests/support/summary.ts';

test('JSON reports omit setup accounts and preserve metrics and workload metadata', () => {
  const report = {
    metrics: { checks: { values: { fails: 0 } } },
    variant: 'b',
  };
  const data = { ...report, setup_data: [{ password: 'fixture' }] };

  const output = jsonSummary('mixed-b', data);

  assert.deepEqual(JSON.parse(output['/results/mixed-b.json']), report);
  assert.equal(data.setup_data.length, 1);
});
