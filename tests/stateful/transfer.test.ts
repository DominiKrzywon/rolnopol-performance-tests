import { check, group, sleep } from 'k6';
import { Counter, Rate, Trend } from 'k6/metrics';
import { loginUser } from '../api/auth.api.ts';
import {
  fundAccount,
  getFinancialAccount,
  transferFunds,
} from '../api/financial.api.ts';
import { registerAccounts } from '../journeys/browsing.ts';
import { jsonField } from '../support/json.ts';
import { jsonSummary } from '../support/summary.ts';
import { profile, rounds, vus } from './options.ts';
export { options } from './options.ts';

const amount = 1;
const budget = amount * rounds;
const successfulTransfers = new Counter('successful_transfers');
const transferSuccessRate = new Rate('transfer_success_rate');
const transferWindow = new Trend('transfer_window_epoch_ms');

export function setup() {
  const accounts = registerAccounts(2 * vus);
  const pairs = Array.from({ length: vus }, (_, index) => ({
    sender: accounts[2 * index],
    recipient: accounts[2 * index + 1],
  }));
  for (const pair of pairs) {
    const token = signIn(pair.sender);
    if (!token || !fundSender(token))
      throw new Error('Sender preparation failed');
  }
  return pairs;
}

type Pair = {
  sender: ReturnType<typeof registerAccounts>[number];
  recipient: ReturnType<typeof registerAccounts>[number];
};

function signIn(account: Pair['sender']) {
  return group('PERF-002 | Sign in', () => {
    const response = loginUser(account);
    const token = jsonField(response, 'data.token');
    const valid = check(response, {
      'login: status is 200': (r) => r.status === 200,
      'login: session token issued': () =>
        typeof token === 'string' && token.trim().length > 0,
    });
    if (valid && typeof token === 'string') return token;
  });
}

function readAccount(
  token: string,
  expected: number,
  role: 'sender' | 'recipient',
) {
  return group(`PERF-005 | Verify ${role} account`, () => {
    const response = getFinancialAccount(token);
    const id = jsonField(response, 'data.account.userId');
    const valid = check(response, {
      'account: status is 200': (r) => r.status === 200,
      'account: balance matches expected amount': (r) =>
        jsonField(r, 'data.account.balance') === expected,
      'account: user ID is valid': () =>
        typeof id === 'number' && Number.isSafeInteger(id) && id > 0,
    });
    if (valid && typeof id === 'number') return id;
  });
}

function fundSender(sender: string) {
  return group('Setup | Fund sender', () => {
    const response = fundAccount(sender, budget);
    return check(response, {
      'funding: status is 201': (r) => r.status === 201,
      'funding: amount matches budget': (r) =>
        jsonField(r, 'data.transaction.amount') === budget,
    });
  });
}

function preparePair(pair: Pair) {
  const sender = signIn(pair.sender);
  const recipient = signIn(pair.recipient);
  if (!sender || !recipient) return;
  const senderId = readAccount(sender, budget, 'sender');
  const recipientId = readAccount(recipient, 0, 'recipient');
  if (senderId && recipientId && senderId !== recipientId)
    return { sender, recipient, recipientId };
}

// Each VU owns one pair for the entire series.
let session: ReturnType<typeof preparePair>;

export default function (pairs: Pair[]) {
  if (__ITER === 0) session = preparePair(pairs[__VU - 1]);
  if (!session) return;
  const { sender, recipient, recipientId } = session;
  if (__ITER === 0) transferWindow.add(Date.now());
  group('PERF-007 | Transfer funds', () => {
    const response = transferFunds(sender, recipientId, amount);
    const success = check(response, {
      'transfer: status is 200': (r) => r.status === 200,
      'transfer: amount confirmed': (r) =>
        jsonField(r, 'data.success') === true &&
        jsonField(r, 'data.amount') === amount,
    });
    transferSuccessRate.add(success);
    successfulTransfers.add(success ? 1 : 0);
  });
  if (__ITER + 1 < rounds) {
    sleep(1);
    return;
  }
  transferWindow.add(Date.now());
  group('Verify final balances', () => {
    readAccount(sender, 0, 'sender');
    readAccount(recipient, budget, 'recipient');
  });
}

export function handleSummary(data: {
  metrics: Record<string, { values: Record<string, number> }>;
}) {
  const window = data.metrics.transfer_window_epoch_ms?.values;
  const completed = data.metrics.successful_transfers?.values.count;
  const seconds = window && (window.max - window.min) / 1000;
  const transferTps =
    seconds > 0 && completed === vus * rounds ? completed / seconds : null;
  return jsonSummary(`transfer-${profile}`, { ...data, transferTps });
}
