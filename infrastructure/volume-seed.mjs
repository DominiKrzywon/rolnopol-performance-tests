import { createRequire } from 'node:module';
import process from 'node:process';

const load = createRequire('/app/api/index.js');
const financial = load('../services/financial.service');
const initialize = financial.initializeAccount;
const size = Number(process.env.VOLUME_HISTORY);

if (![10, 100, 1000, 5000].includes(size)) throw new Error('Invalid volume');

// The first sequential registration is the sender. Seed once before login.
financial.initializeAccount = async function (userId) {
  const account = await initialize.call(this, userId);

  if (account.transactions.length) return account;
  financial.initializeAccount = initialize;

  const data = await this._getData();
  const sender = data.accounts.find((item) => item.id === account.id);
  this._ensureCounters(data);

  const start = Date.parse(sender.createdAt) - size * 1000;
  sender.createdAt = new Date(start).toISOString();

  for (let index = 0; index < size; index++) {
    // Balanced pairs followed by two credits keep the starting balance fixed.
    const credit = index >= size - 2;
    const income = credit || index % 2 === 0;
    const amount = credit ? 15 : 1;
    const balanceBefore = sender.balance;
    sender.balance += income ? amount : -amount;
    sender.transactions.push({
      id: ++data.counters.lastTransactionId,
      type: income ? 'income' : 'expense',
      amount,
      description: 'Volume fixture',
      category: 'general',
      referenceId: null,
      timestamp: new Date(start + index * 1000).toISOString(),
      balanceBefore,
      balanceAfter: sender.balance,
    });
  }

  await this._saveData(data);

  return sender;
};
