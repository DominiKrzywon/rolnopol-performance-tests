# Stage 10 — Mixed workload experiment

**Proposed design.** Does adding transfers and purchases at 7% of scheduled
operations increase successful read latency for users on separate accounts?
The shares are a synthetic hypothesis. Production traffic data is unavailable.

## Define the unit before choosing the executor

One scheduled operation makes one business HTTP request. Interpret browsing
as PERF-003 (profile) for this experiment. The existing [browse journey](../tests/journeys/browsing.ts)
reads profile, offers and account in sequence. Calling it for 50 of every
100 starts would produce 200 business requests, including just seven writes.
Keep that journey intact for the original load comparison.

| Operation         | Share in mixed run | Starts per 50 s | Starts per 300 s | Starts/s |
| ----------------- | -----------------: | --------------: | ---------------: | -------: |
| PERF-003 Profile  |                50% |              50 |              300 |     1.00 |
| PERF-004 Offers   |                20% |              20 |              120 |     0.40 |
| PERF-005 Account  |                15% |              15 |               90 |     0.30 |
| PERF-006 History  |                 8% |               8 |               48 |     0.16 |
| PERF-007 Transfer |                 5% |               5 |               30 |     0.10 |
| PERF-008 Purchase |                 2% |               2 |               12 |     0.04 |
| Total             |               100% |             100 |              600 |     2.00 |

These are targets. Count registration, login, funding, inventory creation
and verification separately even when they use the same endpoint.

## Compare three conditions

- **A, reads only.** Keep the four read streams above at 558 starts in 300 s.
- **B, mixed.** Keep A unchanged and add 30 transfers and 12 purchases.
- **C, equal total traffic.** Replace the 42 write slots in B with extra
  profile reads. Tag these separately and exclude them from the four
  comparison series. This controls for added request count, with profile
  reads as the chosen substitute.

Use the same starting data, monitoring, default persistence and API limits
on fresh dedicated local instances. Run a 50 s pilot per condition first.
Then rotate A/B/C, B/C/A and C/A/B in sequential 300 s runs to reduce order
bias. Keep the same warm-up policy across runs. Record cold starts and
first-use authentication separately. Archive each run before continuing.

## Schedule and data budgets

Use independent k6 constant-arrival-rate scenarios with the integer rates
above and a 50 s time unit. A slow write should not delay the next scheduled
read. Avoid a trailing sleep and random per-iteration selection. Stagger
starts within the first interval to reduce synchronized bursts. Check actual
timestamps for recurring overlaps. Start with two preallocated VUs per read
stream and one per write stream, capped at those values for the pilot.
Keep the same limits for the replacement streams in C. Allow 35 s for
in-flight work to finish. Recalibrate before comparison if starts drop.

- At 2 starts/s expect about 60 business requests per 30 s against the
  [100-request limit](TEST_PLAN.md#reset-and-load-constraints). Check actual
  windows including setup and verification. Allow a full 30 s quiet period
  after provisioning. Verify token lifetime covers the run and drain.
- [Stage 9](reports/write-scaling.md) observed about 4 s of ledger hold per
  write. At 0.14 writes/s this suggests roughly 0.56 seconds of ledger work
  per second. Bursts can still queue. This estimate cannot predict read p95.
- Prepare isolated readers with identical starting histories, one sender
  and recipient, and a separate buyer and seller in all conditions. Use
  5 ROL and two distinct 25 ROL offers for the pilot, then 30 ROL and
  twelve offers with 300 ROL buyer funding for the full run. Give the
  pilot buyer 50 ROL. Map each purchase to a unique offer by scenario
  iteration index. Guard against extra boundary starts before sending writes.
- Keep sessions VU-local. Reuse [API helpers](../tests/api) and native groups
  and checks from PERF-003 through PERF-008. Fail on missing credentials,
  ambiguous writes or exhausted inventory. Never retry a timed-out write.
  After draining, reconcile balances and ownership against confirmed writes.
  A and C should leave writer state unchanged. Record offer counts and
  response sizes because purchases change the marketplace seen by readers.

## Evidence and interpretation

1. For each stream report planned starts, actual business attempts, completed
   responses by status, valid outcomes, dropped starts and interruptions.
   Divide attempts by all business attempts for achieved shares and by
   scheduled seconds for offered rates. Report successful completions within
   the window per second and late completions separately. Explain boundary
   differences. Reconcile all HTTP calls including support traffic with k6
   JSON and Prometheus. A dropped iteration sends no HTTP request.
2. Reject a clean comparison on 429s, HTTP or business failures, dropped
   starts, interruptions, unexpected counts or incorrect final state.
   Preserve failed evidence. Inspect generator and app CPU and memory,
   ledger wait and hold times, and request timing before attributing cause.
3. For each original read stream report HTTP 200 sample count, p50 and p95
   in ms per run. Compare B minus A and B minus C within each round.
   Show the range across rounds. Avoid averaging percentiles. With only 48
   history samples per full run, treat its tail as exploratory.
4. A repeatable rise in B against both controls beyond run-to-run variation
   supports a write-related effect. Similar rises in B and C leave total
   traffic as an explanation. Overlapping results are inconclusive. A change
   confined to offers warrants checking payload size first. A shared write
   queue alone does not demonstrate that reads wait on the same lock.
5. Record app and test revisions, local changes, tool versions, host resources,
   limits, persistence, monitoring, schedule, run IDs and exclusions using
   the [existing report](reports/stateful-workflows.md) as a template.
   Defer latency gates to Stage 12.

## Implementation status

Stage 10.2 exposes four independent reads in [browsing.ts](../tests/journeys/browsing.ts).
Each function takes a VU's session token and makes one request with its own
group and checks. Pass the expected email to `readProfile` to verify ownership.
The existing `browse` journey still signs in once per VU and calls
`readProfile`, `readMarketplaceOffers` and `readFinancialAccount` in order.
Only [session smoke](../tests/smoke/session.test.ts) adds `readTransactionHistory`
after a successful sign-in on this journey.

Stage 10.3 will use the individual operations in the mixed pilot. Define the
scenario options, data setup, local runner and separate reports. Review pilot
counts, VU use and final state before running the longer comparison.
