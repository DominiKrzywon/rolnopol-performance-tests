# Performance test cases

Expected counts below assume successful execution with the default [workload](TEST_PLAN.md).
The health report is `summary.json`. Browsing cases share `session.json`.

| ID       | Action                      | Expected outcome                                 | Calls | Checks per call |
| -------- | --------------------------- | ------------------------------------------------ | ----: | --------------: |
| PERF-001 | GET /healthcheck            | HTTP 200 and healthy status                      |     5 |               2 |
| Setup    | POST /register              | HTTP 201 and a successful account response       |     4 |               2 |
| PERF-002 | POST /login                 | HTTP 200 and a non-empty session token per VU    |     4 |               2 |
| PERF-003 | GET /users/profile          | HTTP 200 and the current account email           |    20 |               2 |
| PERF-004 | GET /marketplace/offers     | HTTP 200 and an offers array                     |    20 |               2 |
| PERF-005 | GET /financial/account      | HTTP 200 and a finite numeric balance, even 0    |    20 |               2 |
| PERF-006 | GET /financial/transactions | HTTP 200 and a transactions array (may be empty) |    20 |               2 |

All routes use `/api/v1`. Health expects 10 checks across five requests.
Browsing expects 4 registrations, 4 logins and 20 reads of each of four resources
for a total of 88 requests and 176 checks.

The paced load run reuses PERF-002 through PERF-005 with two registrations,
two logins and one read per resource per iteration. Its counts depend on
response times. See [the closed workload experiment](TEST_PLAN.md#closed-workload-experiment).

The [open workload experiment](TEST_PLAN.md#open-workload-experiment) uses
the same cases with two registrations and one login per VU that receives work.

The local stress and spike workloads reuse PERF-002 through PERF-005.
Setup creates eight accounts. Expect eight successful logins, one of each
read per completed iteration and two checks per request. Reconcile
`16 + 3 × completed iterations` with k6 and Prometheus. A rejected read
normally fails both checks. Inspect the [phase rules](TEST_PLAN.md#bounded-stress-and-spike)
for the separate overload and recovery criteria.

## PERF-007 — Transfer funds

Each POST to `/api/v1/financial/transfer` must return HTTP 200 and confirm
a successful transfer of 1 ROL. Each pair adds two registrations, three
logins, one funding transaction and four account reads. Check status and
business outcome on each request, plus user ID validity on account reads.

| Profile    | VUs | Transfers per VU | Transfers | Total HTTP | Checks |
| ---------- | --: | ---------------: | --------: | ---------: | -----: |
| smoke      |   1 |                5 |         5 |         15 |     34 |
| small      |   2 |               10 |        20 |         40 |     88 |
| concurrent |   4 |               10 |        40 |         80 |    176 |

### PERF-007 breakpoint

The [arrival-rate profiles](TEST_PLAN.md#transfer-breakpoint) reuse the
one-ROL transfer with eight independent sender and recipient pairs.
Require one confirmed transfer per scheduled start, zero drops and
matching balances for all 16 accounts after drain.

## PERF-008 and PERF-009 — Buy a field

PERF-008 requires a completed HTTP 200 transaction for each unique offer.
Each pair adds two registrations, four logins, one funding request, four
balance reads and two field lists. Each sale adds field creation (201),
offer creation (200) and purchase (200).

PERF-009 adds a second funded buyer for the same field. Require one
completed sale and one unavailable-offer 404 with overlapping requests.
Verify all three balances and field lists after both responses.

| Profile    | VUs | Buyers | Offers | Attempts | Sales | Total HTTP | Checks |
| ---------- | --: | -----: | -----: | -------: | ----: | ---------: | -----: |
| smoke      |   1 |      1 |      3 |        3 |     3 |         22 |     48 |
| small      |   2 |      2 |     10 |       10 |    10 |         56 |    120 |
| concurrent |   4 |      4 |     20 |       20 |    20 |        112 |    240 |
| race       |   1 |      2 |      1 |        2 |     1 |         24 |     53 |

## PERF-010 — History volume

One VU executes PERF-005, PERF-006 and PERF-007 in order 30 times.
Start with 10, 100, 1000 or 5000 sender entries. Check the decreasing
balance, ten returned entries and growing total before each transfer.
Run both reads even if the balance check fails. Skip the transfer if either
check fails. Record page size only for the 30 measured reads. The final history check receives no size metric.
Require 30 successful transfers, a final total of initial size plus 30,
and balances of 0 and 30 ROL. Two registrations, two logins, 34 account
reads, 31 history reads and 30 transfers yield 99 requests and 202 checks.

## PERF-011 — Mixed workload pilot

Use [A, B and C](MIXED_WORKLOAD.md) on separate local instances. Each
condition schedules 50 profiles, 20 offer lists, 15 accounts and eight
histories. B adds five 1 ROL transfers and two unique 25 ROL field sales.
C replaces those writes with seven separately tagged profile reads.
The transfer and purchase streams and their replacements use the sender
and buyer sessions respectively. Cache each role separately within its VU.

| Variant | Business requests | Support requests | Total HTTP | Checks | k6 iterations |
| ------- | ----------------: | ---------------: | ---------: | -----: | ------------: |
| A       |                93 |               46 |        139 |    286 |           101 |
| B       |               100 |               50 |        150 |    308 |           110 |
| C       |               100 |               50 |        150 |    308 |           110 |

Setup issues 14 registrations, four logins, two funding calls, four balance
checks, two field creations and two listings. Warm-up adds one login per VU
(eight in A, ten in B and C). B and C also log in the sender and buyer once
during their first scheduled slots. Teardown adds four logins, four balance
reads and two ownership checks. Each HTTP call has two checks plus an ID
check on each of the eight support balance reads. Only warm-up logins count
as separate k6 iterations.

Final sender, recipient, buyer and seller balances must be 0, 5, 0 and
50 ROL in B, or 5, 0, 50 and 0 ROL in A and C. Both fields must belong
exclusively to the buyer in B and to the seller in the controls, as verified
against the two participants' field lists.

### PERF-011 full comparison

Keep the 50 s rates for six cycles. Prepare 12 fields at 25 ROL each,
300 ROL for the buyer and 30 ROL for the sender. The same final state rules
apply with scaled balances. A expects 558 business requests, 624 total HTTP,
566 iterations and 1256 checks. B and C each expect 600 business requests,
670 total HTTP, 610 iterations and 1348 checks. See the [report](reports/mixed-workload.md).

### PERF-011 soak calibration

For 10m and 30m expect respectively 1200 and 3600 business requests,
1294 and 3790 total HTTP requests, 1210 and 3610 iterations, and 2596
and 7588 passing checks per variant. Each extra offer adds two setup
requests. See the [data budgets](STAGE_11.md#112--extend-perf-011-for-a-soak).

Use the same B and C counts and settlement checks for the corresponding
pilot or full duration. Use [bounded local services](RUNNING.md#soak-calibration)
and keep these run IDs separate from the uncapped Stage 10 comparison.
Require all scheduled business completions within the measurement window.
