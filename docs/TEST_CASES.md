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
