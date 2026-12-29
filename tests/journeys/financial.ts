import type { Credentials } from '../api/auth.api.ts';
import { check, group } from 'k6';
import { signIn } from './auth.ts';
import { fundAccount, getFinancialAccount } from '../api/financial.api.ts';
import { jsonField } from '../support/json.ts';

export function readAccount(
  token: string,
  expected: number,
  role: 'sender' | 'recipient' | 'buyer' | 'seller',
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

export function fundUser(sender: string, budget: number) {
  return group('Setup | Fund account', () => {
    const response = fundAccount(sender, budget);

    return check(response, {
      'funding: status is 201': (r) => r.status === 201,
      'funding: amount matches budget': (r) =>
        jsonField(r, 'data.transaction.amount') === budget,
    });
  });
}

export function prepareTransferPair(
  senderAccount: Credentials,
  recipientAccount: Credentials,
  budget: number,
) {
  const sender = signIn(senderAccount);
  const recipient = signIn(recipientAccount);

  if (!sender || !recipient) return;

  const senderId = readAccount(sender, budget, 'sender');
  const recipientId = readAccount(recipient, 0, 'recipient');

  if (senderId && recipientId && senderId !== recipientId)
    return { sender, recipient, recipientId };
}
