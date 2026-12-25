import assert from 'node:assert/strict';
import test from 'node:test';
import { analyze, stopReason } from './pressure.mjs';
import { schedules } from '../tests/stress/schedule.ts';

test('only sustained server errors above the budget trigger the 30s guard', () => {
  const samples = Array.from({ length: 31 }, (_, i) => ({
    metric: 'http_req_duration',
    phase: 'hold-8',
    time: i * 1000,
    status: '429',
  }));
  assert.equal(stopReason(samples, 30000), undefined);
  samples[1].status = '503';
  assert.equal(stopReason(samples, 30000), undefined);
  samples[2].status = '500';
  assert.match(stopReason(samples, 30000), /server errors/);
  assert.equal(stopReason(samples, 32000), undefined);
  for (const p of samples.slice(-3)) p.status = '0';
  assert.match(stopReason(samples, 32000), /transport/);
});

function spike() {
  const samples = [{ metric: 'scenario_start_ms', value: 1000 }];
  function request(operation, status, time, value) {
    samples.push({
      metric: 'http_req_duration',
      operation,
      status,
      time,
      value,
    });
    for (let i = 0; i < 2; i++)
      samples.push({ metric: 'checks', time, value: status === '429' ? 0 : 1 });
  }
  for (let i = 0; i < 8; i++) {
    request('register', '201', 0, 3000);
    request('login', '200', 1000, 1000);
  }
  let iterations = 0;
  for (let second = 0; second < 242; second++) {
    const time = 1000 + second * 1000;
    const peak = second >= 61 && second < 121;
    samples.push({ metric: 'vus', time, value: peak ? 8 : 2 });
    for (const operation of ['profile', 'offers', 'financialAccount']) {
      request(
        operation,
        second >= 61 && second < 132 ? '429' : '200',
        time,
        peak ? 1 : 10,
      );
    }
    iterations++;
  }
  const metrics = {
    iterations: { values: { count: iterations } },
    http_reqs: { values: { count: 16 + iterations * 3 } },
  };
  return { samples, metrics };
}

test('recovery needs a clean window and excludes fast rejections and authentication', () => {
  const { samples, metrics } = spike();
  const result = analyze(samples, schedules.spike, metrics);
  assert.equal(result.valid, true);
  assert.equal(result.recoverySeconds, 10);
  assert.equal(result.functionalSeconds, 10);
  assert.equal(result.sustainedSeconds, 10);
  assert.equal(result.passingWindows, 81);
  assert.equal(result.totalWindows, 91);
  assert.equal(result.phases.baseline.p95, 10);
  assert.equal(result.phases['hold-8'].p95, null);
  assert.equal(result.phases['hold-8'].rejectedP95, 1);
  for (const sample of samples) {
    if (sample.metric === 'http_req_duration' && sample.time >= 133000)
      sample.value = 50;
  }
  assert.equal(
    analyze(samples, schedules.spike, metrics).recoverySeconds,
    null,
  );
});

test('a failed business check or missing samples invalidate the result', () => {
  const { samples, metrics } = spike();
  samples.at(-1).value = 0;
  assert.equal(
    analyze(samples, schedules.spike, metrics).sustainedSeconds,
    null,
  );
  assert.equal(analyze(samples, schedules.spike, metrics).valid, false);
  samples.pop();
  assert.throws(() => analyze(samples, schedules.spike, metrics), /Incomplete/);
});
