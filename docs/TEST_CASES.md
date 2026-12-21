# Performance test cases

Expected counts below assume successful execution with the default [workload](TEST_PLAN.md).
The health report is `summary.json`. Authenticated cases share `session.json`.

| ID       | Action                  | Expected outcome                              | Calls | Checks per call |
| -------- | ----------------------- | --------------------------------------------- | ----: | --------------: |
| PERF-001 | GET /healthcheck        | HTTP 200 and healthy status                   |     5 |               2 |
| Setup    | POST /register          | HTTP 201 and a successful account response    |     4 |               2 |
| PERF-002 | POST /login             | HTTP 200 and a non-empty session token per VU |     4 |               2 |
| PERF-003 | GET /users/profile      | HTTP 200 and the current account email        |    20 |               2 |
| PERF-004 | GET /marketplace/offers | HTTP 200 and an offers array                  |    20 |               2 |

All routes use `/api/v1`. Health expects 10 checks across five requests. Browsing expects 96 checks across 48 requests including setup.

## Learner exercise — PERF-005

Extend the authenticated journey with one GET `/financial/account` per iteration.
Use the existing session and verify HTTP 200 and a finite numeric balance (including zero). Predict
the new request and check counts before running. Add the operation threshold
and update the table after verification. This exercise is pending.
