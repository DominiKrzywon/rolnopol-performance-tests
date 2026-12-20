import { check } from 'k6';
import type { Options } from 'k6/options';

export const options: Options = {
  vus: 1,
  iterations: 1,
  thresholds: { checks: ['rate==1'] },
};

export default function () {
  check(__VU, { 'k6 started a virtual user': (vu) => vu === 1 });
}
