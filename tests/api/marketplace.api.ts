import http from 'k6/http';
import { baseUrl, bearerParams } from './config.ts';

export function getMarketplaceOffers(token: string) {
  return http.get(
    `${baseUrl}/marketplace/offers`,
    bearerParams(token, 'offers'),
  );
}
