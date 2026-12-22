# Performance test plan

## Scope and environment

Verify that the REST v1 health and authenticated browsing flows work under a
small, fixed workload. Run against the dedicated Rolnopol 1.128.0 snapshot
at Git revision `224c68d` inside the internal Compose network. The runner
archives committed files, waits for readiness, runs k6 and removes the containers
and network. Each run starts from the snapshot. See the [README](../README.md)
for installation, local paths and run commands.

## Workload

- Health uses one VU and five shared iterations. Each sends one request and sleeps one second.
- Browsing uses four VUs with five iterations each and a one-minute scenario cap.
  Setup creates four accounts. Each VU logs in once, reads its profile, the
  offers list and its financial account every iteration, with no added delay. Setup traffic contributes
  to HTTP totals. Compose readiness probes run outside k6.

The closed workload allows response time to influence throughput. Treat these
short runs as correctness checks. Capacity, latency budgets and regression
baselines require dedicated experiments with comparable data and resources.

## Verification and evidence

1. Run `npm run typecheck`, `npm run lint` and `npm run format:check`.
2. Run `npm run test:smoke` and `npm run test:session` sequentially. Check exit codes.
3. Inspect the fresh JSON files in `results/smoke`. Verify every configured
   threshold, including 100% checks, zero HTTP failures, completed iterations
   and tagged session counts. Reconcile requests with the [catalog](TEST_CASES.md).
4. If a count is short, inspect setup and login first. Check for HTTP 429 before
   attributing errors to resource saturation. Inspect failed assertions under
   `root_group.groups`, including nested setup groups.
5. Record app and test revisions, working-tree changes, k6 version, environment
   and workload with measured results. Archive evidence before rerunning because
   the next run reuses the same report paths.

## Reset and load constraints

Run `npm run test:reset` with Docker Desktop running. The runner reads only the
array length from `/app/data/users.json` before and after the browsing suite.
It checks that one account was added per VU and that recreating the container
restores the original count. The file lives in the container writable layer.
A restart alone preserves that layer. Equal counts do not verify individual
records. Reports go to `results/smoke/reset/`.

At Rolnopol revision `224c68d`, the profile, offers and financial account
routes share the API limiter (100 requests per IP per 30 seconds).
Registration and login use the auth limiter (1,000 per IP per 30 seconds).
See `routes/v1/`, `api/limiters.js` and `data/settings.js` in the app.
The default browsing run spends 60 API reads from one generator IP.
For a first paced experiment, two VUs with three reads and a three-second
pause per iteration should stay around 60 reads per 30 seconds. Inspect
HTTP 429 responses before interpreting throughput as application capacity.

## Closed workload experiment

`npm run test:load` runs `constant-vus` for 60 seconds with two VUs and
allows up to 15 seconds for the final iterations to finish. Setup registers
two accounts before the minute starts. The first iteration includes login.
Each iteration sends three sequential reads and then sleeps three seconds.
Longer responses delay the next iteration.

Estimate the read rate as 2 × 3 / (3 + mean time for three reads in seconds).
The upper estimate of 2 reads/s ignores login and request time. Traffic
arrives in bursts. The aggregate HTTP rate also includes setup and login
and uses the whole run duration, so compare like intervals.

Require two logins, traffic for each read, all checks passing and zero HTTP
failures. Review interrupted iterations and compare each read count with
completed iterations. For a clean run expect 4 + 3 × iterations requests
and twice as many checks. These are reconciliation rules for the observed
iteration count. No fixed throughput or latency target has been agreed.
