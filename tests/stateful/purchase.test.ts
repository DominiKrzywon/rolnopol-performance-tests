import { check, group, sleep } from 'k6';
import type { Response } from 'k6/http';
import { Counter, Trend } from 'k6/metrics';
import { registerAccounts, requireSignIn } from '../journeys/auth.ts';
import {
  price,
  prepareOffers,
  verifyFields,
  confirmSale as checkSale,
  type Offer,
} from '../journeys/marketplace.ts';
import { buyOffer, buyTogether } from '../api/marketplace.api.ts';
import { fundUser, readAccount } from '../journeys/financial.ts';
import { jsonField } from '../support/json.ts';
import { jsonSummary } from '../support/summary.ts';
import { profile, race, rounds, vus } from './purchase.options.ts';
export { options } from './purchase.options.ts';

const budget = price * rounds;
const sales = new Counter('successful_purchases');
const overlap = new Trend('purchase_overlap_lower_ms', true);
const skew = new Trend('purchase_start_gap_upper_ms', true);
const windowMs = new Trend('purchase_window_epoch_ms');

export function setup() {
  const accounts = registerAccounts(race ? 3 : 2 * vus);

  return Array.from({ length: vus }, (_, index) => {
    const seller = accounts[2 * index];
    const buyers = race ? accounts.slice(1) : [accounts[2 * index + 1]];

    for (const buyer of buyers) {
      if (!fundUser(requireSignIn(buyer), budget))
        throw new Error('Buyer funding failed');
    }

    const token = requireSignIn(seller);
    const offers = prepareOffers(token, index, rounds);

    return { seller, buyers, offers };
  });
}

type Fixture = ReturnType<typeof setup>[number];

function startSession(fixture: Fixture) {
  const seller = requireSignIn(fixture.seller);
  const buyers = fixture.buyers.map((account) => {
    const token = requireSignIn(account);
    const id = readAccount(token, budget, 'buyer');

    if (!id) throw new Error('Invalid buyer account');

    return { token, id };
  });

  const sellerId = readAccount(seller, 0, 'seller');

  if (
    !sellerId ||
    new Set([sellerId, ...buyers.map((b) => b.id)]).size !== buyers.length + 1
  )
    throw new Error('Invalid marketplace participants');

  return { seller, buyers };
}

type Session = ReturnType<typeof startSession>;

function confirmSale(response: Response, offer: Offer, buyerId: number) {
  sales.add(checkSale(response, offer, buyerId) ? 1 : 0);
}

function contest(buyers: Session['buyers'], offer: Offer) {
  const start = Date.now();
  const responses = buyTogether(
    [buyers[0].token, buyers[1].token],
    offer.offerId,
  );
  // The batch encloses both HTTP intervals. Allow 1 ms for clock rounding.
  const elapsed = Date.now() - start + 1;
  const [a, b] = responses.map((r) => r.timings.duration);
  overlap.add(Math.max(0, a + b - elapsed));
  skew.add(Math.max(0, elapsed - Math.min(a, b)));

  const winner = responses.findIndex((r) => r.status === 200);

  const valid = check(responses, {
    'race: exactly one sale and one unavailable offer': (results) =>
      winner >= 0 &&
      results[1 - winner].status === 404 &&
      jsonField(results[1 - winner], 'error') ===
        'Offer not found or not available',
  });

  if (!valid) throw new Error('Unexpected shared offer outcome');

  confirmSale(responses[winner], offer, buyers[winner].id);
  return winner;
}

let session: Session | undefined;

export default function (fixtures: Fixture[]) {
  const fixture = fixtures[__VU - 1];

  if (__ITER === 0) session = startSession(fixture);

  if (!session) return;

  const { seller, buyers } = session;
  const offer = fixture.offers[__ITER];

  if (__ITER === 0) windowMs.add(Date.now());

  let winner: number;
  if (race) {
    winner = group('PERF-009 | Compete for one field', () =>
      contest(buyers, offer),
    );
  } else {
    winner = 0;
    group('PERF-008 | Buy field', () => {
      const [buyer] = buyers;
      const response = buyOffer(buyer.token, offer.offerId);

      confirmSale(response, offer, buyer.id);
    });
  }

  if (__ITER + 1 < rounds) {
    sleep(1);
    return;
  }

  windowMs.add(Date.now());

  group('Verify settled purchases', () => {
    readAccount(seller, budget, 'seller');
    verifyFields(seller, fixture.offers, false);

    buyers.forEach(({ token }, index) => {
      readAccount(token, index === winner ? 0 : budget, 'buyer');
      verifyFields(token, fixture.offers, index === winner);
    });
  });
}

export function handleSummary(data: {
  metrics: Record<string, { values: Record<string, number> }>;
}) {
  const window = data.metrics.purchase_window_epoch_ms?.values;
  const seconds = window && (window.max - window.min) / 1000;
  const completed = data.metrics.successful_purchases?.values.count;
  const purchaseTps =
    seconds > 0 && completed === vus * rounds ? completed / seconds : null;

  return jsonSummary(`purchase-${profile}`, { ...data, purchaseTps });
}
