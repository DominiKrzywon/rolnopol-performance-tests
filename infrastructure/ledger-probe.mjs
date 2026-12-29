import { AsyncLocalStorage } from 'node:async_hooks';
import { createRequire } from 'node:module';
import { basename } from 'node:path';
import { performance } from 'node:perf_hooks';
import console from 'node:console';

// Preload only in the dedicated app, before services capture the lock function.
const load = createRequire('/app/api/index.js');
const ledger = load('../helpers/ledger');
const database = load('../data/json-database').prototype;
const current = new AsyncLocalStorage();
const lock = ledger.withLedgerLock;
const persist = database.persist;

database.persist = async function (...args) {
  const sample = current.getStore();

  if (!sample || basename(this.filePath) !== 'financial.json')
    return persist.apply(this, args);

  const start = performance.now();
  const result = await persist.apply(this, args);
  sample.persistMs += performance.now() - start;
  sample.writes++;

  return result;
};

ledger.withLedgerLock = function (operation) {
  // A transfer re-enters the lock for each side of the payment.
  if (current.getStore()) return lock(operation);

  const queued = performance.now();

  return lock(async () => {
    const entered = performance.now();
    const sample = { waitMs: entered - queued, persistMs: 0, writes: 0 };
    const result = await current.run(sample, operation);
    sample.heldMs = performance.now() - entered;
    console.log('PERF_LEDGER ' + JSON.stringify(sample));

    return result;
  });
};
