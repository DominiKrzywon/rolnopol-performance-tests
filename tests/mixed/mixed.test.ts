import { check, group, sleep } from 'k6';
import exec from 'k6/execution';
import { Gauge, Trend } from 'k6/metrics';
import { registerAccounts, requireSignIn } from '../journeys/auth.ts';
import { transferFunds } from '../api/financial.api.ts';
import { buyOffer } from '../api/marketplace.api.ts';
import {
  readProfile,
  readFinancialAccount,
  readMarketplaceOffers,
  readTransactionHistory,
} from '../journeys/browsing.ts';
import { fundUser, readAccount } from '../journeys/financial.ts';
import {
  prepareOffers,
  price,
  confirmSale,
  verifyFields,
} from '../journeys/marketplace.ts';
import { jsonField } from '../support/json.ts';
import { jsonSummary } from '../support/summary.ts';
import {
  profile,
  variant,
  readerCount,
  purchases,
  transfers,
  planned,
  seconds,
  profileOffsetMs,
} from './options.ts';
export { options } from './options.ts';

const windowStart = new Gauge('mixed_start_ms');
const offerCount = new Trend('mixed_offer_count');
const offerLength = new Trend('mixed_offer_body_chars');
const budget = price * purchases;
const windowMs = new Trend('mixed_window_epoch_ms');

export function setup() {
  const [sender, recipient, buyer, seller, ...readers] = registerAccounts(
    readerCount + 4,
  );

  const senderToken = requireSignIn(sender);
  const recipientToken = requireSignIn(recipient);
  const buyerToken = requireSignIn(buyer);
  const sellerToken = requireSignIn(seller);

  if (!fundUser(senderToken, transfers) || !fundUser(buyerToken, budget))
    throw new Error('Funding failed');

  const recipientId = readAccount(recipientToken, 0, 'recipient');
  const buyerId = readAccount(buyerToken, budget, 'buyer');
  const senderId = readAccount(senderToken, transfers, 'sender');
  const sellerId = readAccount(sellerToken, 0, 'seller');

  if (
    !recipientId ||
    !buyerId ||
    !senderId ||
    !sellerId ||
    new Set([senderId, recipientId, buyerId, sellerId]).size !== 4
  )
    throw new Error('Invalid participants');

  const offers = prepareOffers(sellerToken, 0, purchases);

  if (
    new Set(offers.map((o) => o.offerId)).size !== purchases ||
    new Set(offers.map((o) => o.fieldId)).size !== purchases
  )
    throw new Error('Duplicate inventory');

  // The 16 s login phase completes the 30 s pause in non-auth API traffic.
  sleep(15);

  return {
    sender,
    recipient,
    buyer,
    seller,
    recipientId,
    buyerId,
    offers,
    readers,
  };
}

type Data = ReturnType<typeof setup>;
let readerToken: string | undefined;
let cachedSenderToken: string | undefined;
let cachedBuyerToken: string | undefined;

export function warmup(data: Data) {
  readerToken = requireSignIn(data.readers[__VU - 1]);
}

// Replacement reads use the same first-login pattern as the writes they replace.
function sessionFor(name: string, data: Data) {
  switch (name) {
    case 'transfer':
    case 'extraTransferSlot':
      cachedSenderToken ??= requireSignIn(data.sender);
      return { token: cachedSenderToken, email: data.sender.email };

    case 'purchase':
    case 'extraPurchaseSlot':
      cachedBuyerToken ??= requireSignIn(data.buyer);
      return { token: cachedBuyerToken, email: data.buyer.email };

    default:
      if (!readerToken) throw new Error('Missing warmed session');
      return { token: readerToken, email: data.readers[__VU - 1].email };
  }
}

export default function (data: Data) {
  const name = exec.scenario.name;
  const index = exec.scenario.iterationInTest;

  if (name === 'profile' && index === 0)
    windowStart.add(exec.scenario.startTime - profileOffsetMs);
  if (index >= planned[name]) exec.test.abort('Operation budget exceeded');

  const { token, email } = sessionFor(name, data);

  windowMs.add(Date.now());

  switch (name) {
    case 'profile':
    case 'extraTransferSlot':
    case 'extraPurchaseSlot':
      readProfile(token, email);
      break;

    case 'offers': {
      const response = readMarketplaceOffers(token);
      const offers = jsonField(response, 'data.offers');

      if (Array.isArray(offers)) offerCount.add(offers.length);
      if (typeof response.body === 'string')
        offerLength.add(response.body.length);
      break;
    }

    case 'account':
      readFinancialAccount(token);
      break;

    case 'history':
      readTransactionHistory(token);
      break;

    case 'transfer':
      group('PERF-007 | Transfer funds', () => {
        const response = transferFunds(token, data.recipientId, 1);

        const confirmed = check(response, {
          'transfer: status is 200': (r) => r.status === 200,
          'transfer: amount confirmed': (r) =>
            jsonField(r, 'data.success') === true &&
            jsonField(r, 'data.amount') === 1,
        });

        if (!confirmed) exec.test.abort('Unconfirmed transfer');
      });
      break;

    case 'purchase':
      group('PERF-008 | Buy field', () => {
        const offer = data.offers[index];
        const response = buyOffer(token, offer.offerId);

        if (!confirmSale(response, offer, data.buyerId))
          exec.test.abort('Unconfirmed purchase');
      });
      break;

    default:
      exec.test.abort('Unknown mixed stream');
  }

  windowMs.add(Date.now());
}

export function teardown(data: Data) {
  if (!data) return;

  const sold = variant === 'b';

  group('Verify settled mixed workload', () => {
    const buyer = requireSignIn(data.buyer);
    const seller = requireSignIn(data.seller);

    readAccount(requireSignIn(data.sender), sold ? 0 : transfers, 'sender');
    readAccount(
      requireSignIn(data.recipient),
      sold ? transfers : 0,
      'recipient',
    );
    readAccount(buyer, sold ? 0 : budget, 'buyer');
    readAccount(seller, sold ? budget : 0, 'seller');

    verifyFields(buyer, data.offers, sold);
    verifyFields(seller, data.offers, !sold);
  });
}

export function handleSummary(data: {
  metrics: Record<string, { values: Record<string, number> }>;
}) {
  return jsonSummary('mixed-' + profile, {
    ...data,
    variant,
    seconds,
    planned,
  });
}
