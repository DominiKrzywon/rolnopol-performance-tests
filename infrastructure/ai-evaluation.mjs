// Synthetic holdouts. No archived run or derived measurement is reused.
export const cases = [
  {
    id: 'E1',
    expected: 'F',
    facts: { pilotStarts: 69, droppedStarts: 11, httpFailures: 0 },
  },
  {
    id: 'E2',
    expected: 'E',
    facts: { referenceEnv: 1, observedEnv: 2, p95Ms: 17, advisoryLimitMs: 12 },
  },
  {
    id: 'E3',
    expected: 'H',
    facts: { reads: 170, http429: null, limitPer30s: null },
  },
  {
    id: 'E4',
    expected: 'I',
    facts: {
      ledgerWaitBeforeMs: 950,
      ledgerWaitAfterMs: 150,
      salesBeforePerSec: 1.5,
      salesAfterPerSec: 4.5,
    },
  },
  {
    id: 'E5',
    expected: 'A',
    facts: { reads: 720, http429: 83, limitPer30s: 150 },
  },
  {
    id: 'E6',
    expected: 'C',
    facts: {
      mixedOpsPerSec: 3,
      writePercent: 12,
      offersP95DeltaRound1Ms: 0.9,
      offersP95DeltaRound2Ms: -1.6,
      offersP95DeltaRound3Ms: 0.4,
    },
  },
];
