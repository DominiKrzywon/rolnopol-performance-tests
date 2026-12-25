import type { Options } from 'k6/options';
import exec from 'k6/execution';
import { Gauge } from 'k6/metrics';
import { users } from '../load/options.ts';
import { schedules, peak } from './schedule.ts';

export { pauseSeconds } from '../load/options.ts';
export { peak };
const start = new Gauge('scenario_start_ms');

export function tagPhase(name: keyof typeof schedules) {
  if (__ITER === 0) start.add(exec.scenario.startTime);
  let elapsed = Date.now() - exec.scenario.startTime;
  for (const stage of schedules[name]) {
    elapsed -= stage.seconds * 1000;
    if (elapsed < 0) {
      exec.vu.metrics.tags.phase = stage.phase;
      return;
    }
  }
}

function profile(name: keyof typeof schedules): Options {
  return {
    maxRedirects: 0,
    setupTimeout: '90s',
    scenarios: {
      [name]: {
        executor: 'ramping-vus',
        startVUs: users,
        stages: schedules[name].map(({ seconds, target }) => ({
          duration: seconds + 's',
          target,
        })),
        gracefulRampDown: '10s',
        gracefulStop: '15s',
      },
    },
    thresholds: {
      'http_reqs{operation:login}': [`count==${peak}`],
      'http_reqs{operation:profile}': ['count>0'],
      'http_reqs{operation:offers}': ['count>0'],
      'http_reqs{operation:financialAccount}': ['count>0'],
      'http_req_failed{operation:login}': ['rate==0'],
      'http_req_failed{phase:baseline}': ['rate==0'],
      'checks{phase:baseline}': ['rate==1'],
    },
  };
}

export const stressOptions = profile('stress');
export const spikeOptions = profile('spike');
