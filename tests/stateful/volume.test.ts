import { check, group, sleep } from 'k6';
import { Counter, Trend } from 'k6/metrics';
import { registerAccounts } from '../journeys/auth.ts';
import {
  getFinancialAccount,
  getTransactionHistory,
  transferFunds,
} from '../api/financial.api.ts';
import { readAccount, prepareTransferPair } from '../journeys/financial.ts';
import { jsonField } from '../support/json.ts';
import { jsonSummary } from '../support/summary.ts';
import { historySize, rounds } from './volume.options.ts';
export { options } from './volume.options.ts';

const successful = new Counter('successful_transfers');
const windowMs = new Trend('volume_window_epoch_ms');
const accountLength = new Trend('account_body_chars');
const pageLength = new Trend('history_body_chars');

export function setup() {
  return registerAccounts(2);
}

function history(token: string, total: number) {
  const response = getTransactionHistory(token, 10);
  const page = jsonField(response, 'data.transactions');
  if (total < historySize + rounds && typeof response.body === 'string')
    pageLength.add(response.body.length);
  return check(response, {
    'history: status is 200': (r) => r.status === 200,
    'history: expected total and ten entries': (r) =>
      jsonField(r, 'data.total') === total &&
      Array.isArray(page) &&
      page.length === 10,
  });
}

let session: ReturnType<typeof prepareTransferPair>;
export default function (accounts: ReturnType<typeof setup>) {
  if (__ITER === 0)
    session = prepareTransferPair(accounts[0], accounts[1], rounds);
  if (!session) return;
  const { sender, recipient, recipientId } = session;
  if (__ITER === 0) windowMs.add(Date.now());
  const accountOk = group('PERF-005 | Measure account', () => {
    const response = getFinancialAccount(sender);
    if (typeof response.body === 'string')
      accountLength.add(response.body.length);
    return check(response, {
      'account: status is 200': (r) => r.status === 200,
      'account: expected remaining balance': (r) =>
        jsonField(r, 'data.account.balance') === rounds - __ITER,
    });
  });
  const pageOk = group('PERF-006 | Measure page', () =>
    history(sender, historySize + __ITER),
  );
  if (!accountOk || !pageOk) return;
  group('PERF-007 | Transfer funds', () => {
    const response = transferFunds(sender, recipientId, 1);
    const ok = check(response, {
      'transfer: status is 200': (r) => r.status === 200,
      'transfer: one ROL confirmed': (r) =>
        jsonField(r, 'data.success') === true &&
        jsonField(r, 'data.amount') === 1,
    });
    successful.add(ok ? 1 : 0);
  });
  if (__ITER + 1 < rounds) {
    sleep(0.4);
    return;
  }
  windowMs.add(Date.now());
  group('Verify volume outcome', () => {
    readAccount(sender, 0, 'sender');
    readAccount(recipient, rounds, 'recipient');
    history(sender, historySize + rounds);
  });
}

export function handleSummary(data: object) {
  return jsonSummary(`volume-${historySize}`, data);
}
