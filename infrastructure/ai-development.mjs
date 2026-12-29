import { change } from './compare-baseline.mjs';

const advisory = change(9, { medianMs: 6, madMs: 0.5 }, 1);
export const cases = [
  {
    id: 'D1',
    expected: 'A',
    facts: { reads: 480, http429: 280, limitPer30s: 100 },
  },
  {
    id: 'D2',
    expected: 'B',
    facts: {
      ledgerWaitBeforeMs: 3036.97,
      ledgerWaitAfterMs: 11114.8,
      salesBeforePerSec: 0.2475,
      salesAfterPerSec: 0.2475,
    },
  },
  {
    id: 'D3',
    expected: 'C',
    facts: {
      mixedOpsPerSec: 2,
      writePercent: 7,
      offersP95DeltaRound1Ms: -2.88,
      offersP95DeltaRound2Ms: 0.25,
      offersP95DeltaRound3Ms: -0.27,
    },
  },
  {
    id: 'D4',
    expected: advisory.warning ? 'D' : 'J',
    facts: {
      referenceEnv: 1,
      observedEnv: 1,
      p95Ms: advisory.p95Ms,
      advisoryLimitMs: advisory.limitMs,
    },
  },
  {
    id: 'D5',
    expected: 'G',
    facts: { pilotStarts: 18, droppedStarts: 0, httpFailures: 0 },
  },
  {
    id: 'D6',
    expected: 'H',
    facts: { pilotStarts: 30, droppedStarts: null, httpFailures: null },
  },
];
