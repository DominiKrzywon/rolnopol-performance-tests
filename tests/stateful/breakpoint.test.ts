import { check, group } from 'k6';
import exec from 'k6/execution';
import { Counter, Trend } from 'k6/metrics';
import { registerAccounts } from '../journeys/browsing.ts';
import { fundUser, readAccount, signIn } from '../journeys/financial.ts';
import { transferFunds } from '../api/financial.api.ts';
import { jsonField } from '../support/json.ts';
import { jsonSummary } from '../support/summary.ts';
import {
  pairs,
  profile,
  rate,
  seconds,
  target,
  total,
  recovery,
} from './breakpoint.options.ts';
export { options } from './breakpoint.options.ts';

const budget = 12;
const confirmed = new Counter('successful_transfers');
const windowMs = new Trend('breakpoint_window_epoch_ms');
const start = new Trend('demand_start_ms');
function login(account: Parameters<typeof signIn>[0]) {
  const token = signIn(account);
  if (!token) throw new Error('Breakpoint login failed');
  return token;
}

export function setup() {
  const accounts = registerAccounts(2 * pairs);
  return Array.from({ length: pairs }, (_, i) => {
    const sender = accounts[2 * i],
      recipient = accounts[2 * i + 1];
    const token = login(sender);
    if (!fundUser(token, budget)) throw new Error('Funding failed');
    const senderId = readAccount(token, budget, 'sender');
    const recipientId = readAccount(login(recipient), 0, 'recipient');
    if (!senderId || !recipientId || senderId === recipientId)
      throw new Error('Invalid pair');
    return { sender, recipient, recipientId };
  });
}
type Data = ReturnType<typeof setup>;
const sessions: string[] = [];
export default function (data: Data) {
  const demand = exec.scenario.name === 'demand';
  const index = exec.scenario.iterationInTest;
  if (index >= (demand ? target : total - target))
    exec.test.abort('Transfer budget exceeded');
  if (demand && index === 0) start.add(exec.scenario.startTime);
  // The scheduler can assign successive iterations to different VUs.
  const slot = ((demand ? 0 : target) + index) % pairs;
  const pair = data[slot];
  const token = (sessions[slot] ??= login(pair.sender));
  group('PERF-007 | Transfer funds', () => {
    windowMs.add(Date.now());
    const response = transferFunds(token, pair.recipientId, 1);
    windowMs.add(Date.now());
    const ok = check(response, {
      'transfer: status is 200': (r) => r.status === 200,
      'transfer: amount confirmed': (r) =>
        jsonField(r, 'data.success') === true &&
        jsonField(r, 'data.amount') === 1,
    });
    if (!ok) exec.test.abort('Unconfirmed transfer');
    confirmed.add(1);
  });
}
export function teardown(data: Data) {
  data.forEach(({ sender, recipient }, i) => {
    const count = Math.floor(total / pairs) + Number(i < total % pairs);
    readAccount(login(sender), budget - count, 'sender');
    readAccount(login(recipient), count, 'recipient');
  });
}
export function handleSummary(data: object) {
  return jsonSummary('breakpoint-' + profile, {
    ...data,
    rate,
    seconds,
    recovery,
  });
}
