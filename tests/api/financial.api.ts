import { baseUrl, bearerParams } from './config.ts';
import http from 'k6/http';

function postFinancial(
  token: string,
  operation: string,
  path: string,
  body: object,
) {
  const params = bearerParams(token, operation);
  return http.post(`${baseUrl}/financial/${path}`, JSON.stringify(body), {
    ...params,
    // Four concurrent transfers can queue behind the shared ledger lock.
    timeout: '30s',
    headers: { ...params.headers, 'Content-Type': 'application/json' },
  });
}

export function fundAccount(token: string, amount: number) {
  return postFinancial(token, 'fundAccount', 'transactions', {
    type: 'income',
    amount,
    description: 'Performance test funding',
    // Synthetic card accepted by the local simulator.
    cardNumber: '4111111111111111',
    cvv: '123',
  });
}

export function transferFunds(token: string, toUserId: number, amount: number) {
  return postFinancial(token, 'transfer', 'transfer', {
    toUserId,
    amount,
    description: 'Performance test transfer',
  });
}

export function getFinancialAccount(token: string) {
  return http.get(
    `${baseUrl}/financial/account`,
    bearerParams(token, 'financialAccount'),
  );
}

export function getTransactionHistory(token: string) {
  return http.get(
    `${baseUrl}/financial/transactions`,
    bearerParams(token, 'transactionHistory'),
  );
}
