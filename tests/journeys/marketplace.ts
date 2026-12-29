import { check, group, sleep } from 'k6';
import type { Response } from 'k6/http';
import { createField, getFields } from '../api/farm.api.ts';
import { createFieldOffer } from '../api/marketplace.api.ts';
import { jsonField } from '../support/json.ts';

export const price = 25;
export type Offer = { fieldId: number; offerId: number };

function createdId(response: Response, path: string, status: number) {
  const id = jsonField(response, path);

  const valid = check(response, {
    [`creation: status is ${status}`]: (r) => r.status === status,
    'creation: positive identifier': () =>
      typeof id === 'number' && Number.isSafeInteger(id) && id > 0,
  });

  if (!valid || typeof id !== 'number')
    throw new Error('Marketplace fixture creation failed');
  return id;
}

export function prepareOffers(token: string, index: number, rounds: number) {
  return Array.from({ length: rounds }, (_, round) => {
    // Leave room for setup calls under the 100-request API limit.
    if (round > 0 && round % 30 === 0) sleep(31);

    const fieldId = group('Setup | Create field', () =>
      createdId(
        createField(token, `Farm ${index + 1} Field ${round + 1}`),
        'data.id',
        201,
      ),
    );
    const offerId = group('Setup | List field', () =>
      createdId(createFieldOffer(token, fieldId, price), 'data.offer.id', 200),
    );

    return { fieldId, offerId };
  });
}

export function confirmSale(response: Response, offer: Offer, buyerId: number) {
  return check(response, {
    'purchase: status is 200': (r) => r.status === 200,
    'purchase: matching sale completed': (r) =>
      jsonField(r, 'data.transaction.status') === 'completed' &&
      jsonField(r, 'data.transaction.offerId') === offer.offerId &&
      jsonField(r, 'data.transaction.itemId') === offer.fieldId &&
      jsonField(r, 'data.transaction.buyerId') === buyerId &&
      jsonField(r, 'data.transaction.price') === price,
  });
}

export function verifyFields(token: string, offers: Offer[], owns: boolean) {
  const response = getFields(token);
  const fields = jsonField(response, 'data');

  check(response, {
    'fields: status is 200': (r) => r.status === 200,
    'fields: ownership matches sales': () =>
      Array.isArray(fields) &&
      offers.every(
        ({ fieldId }) =>
          fields.filter(
            (field) =>
              field &&
              typeof field === 'object' &&
              'id' in field &&
              field.id === fieldId,
          ).length === Number(owns),
      ),
  });
}
