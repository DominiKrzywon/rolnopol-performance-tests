import { baseUrl, bearerParams, writeParams } from './config.ts';
import http from 'k6/http';

function postFinancial(
  token: string,
  operation: string,
  path: string,
  body: object,
) {
  return http.post(
    `${baseUrl}/financial/${path}`,
    JSON.stringify(body),
    writeParams(token, operation),
  );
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

export function getTransactionHistory(token: string, limit?: number) {
  return http.get(
    `${baseUrl}/financial/transactions${limit ? '?limit=' + limit : ''}`,
    bearerParams(token, 'transactionHistory'),
  );
}
