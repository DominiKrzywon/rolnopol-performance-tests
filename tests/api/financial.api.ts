import { baseUrl, bearerParams } from './config.ts';
import http from 'k6/http';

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
