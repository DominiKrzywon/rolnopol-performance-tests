import http from 'k6/http';
import { baseUrl, bearerParams, writeParams } from './config.ts';

export function createFieldOffer(token: string, itemId: number, price: number) {
  return http.post(
    `${baseUrl}/marketplace/offers`,
    JSON.stringify({ itemType: 'field', itemId, price }),
    writeParams(token, 'createOffer'),
  );
}

const buyUrl = `${baseUrl}/marketplace/buy`;

export function buyOffer(token: string, offerId: number) {
  return http.post(
    buyUrl,
    JSON.stringify({ offerId }),
    writeParams(token, 'purchase'),
  );
}

export function buyTogether(tokens: [string, string], offerId: number) {
  return http.batch(
    tokens.map((token) => ({
      method: 'POST',
      url: buyUrl,
      body: JSON.stringify({ offerId }),
      params: {
        ...writeParams(token, 'contestedPurchase'),
        responseCallback: http.expectedStatuses(200, 404),
      },
    })),
  );
}

export function getMarketplaceOffers(token: string) {
  return http.get(
    `${baseUrl}/marketplace/offers`,
    bearerParams(token, 'offers'),
  );
}
