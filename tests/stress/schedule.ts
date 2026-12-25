import { users } from '../load/options.ts';

export const peak = 8;
export const schedules = {
  stress: schedule([3, 4, 6, peak], 15),
  spike: schedule([peak], 1),
};

function schedule(targets: number[], ramp: number) {
  return [
    { phase: 'baseline', seconds: 60, target: users },
    ...targets.flatMap((target) => [
      { phase: 'ramp-' + target, seconds: ramp, target },
      { phase: 'hold-' + target, seconds: 60, target },
    ]),
    { phase: 'down', seconds: ramp, target: users },
    { phase: 'recovery', seconds: 120, target: users },
  ];
}
