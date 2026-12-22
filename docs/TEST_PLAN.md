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
  offers list, financial account and transaction history every iteration, with no added delay. Setup traffic contributes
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

At Rolnopol revision `224c68d`, the profile, offers, financial account and transaction history
routes share the API limiter (100 requests per IP per 30 seconds).
Registration and login use the auth limiter (1,000 per IP per 30 seconds).
See `routes/v1/`, `api/limiters.js` and `data/settings.js` in the app.
Session smoke sends 80 API reads from one generator IP. The load models omit history to preserve the original three-read comparison.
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

## Open workload experiment

Run `npm run test:arrival` separately. The executor schedules one start every
1.5 seconds for 60 seconds, targeting 40 iterations and 120 reads. Two VUs
are preallocated and capped at two to match the available accounts. Only
VUs assigned work log in. The shared session function has no trailing sleep.

Check zero dropped starts, zero interrupted iterations and one read per
resource per completed iteration. Reconcile requests as two registrations
plus observed logins plus three times completed iterations. Inspect the
actual number of starts near the time boundary. Compare read counts over
the scheduled minute separately from the overall HTTP rate including setup.

Both load models allow up to 15 seconds to finish active iterations after
scheduling stops. This is a local budget. Multiple sequential five-second
timeouts can exceed it. Check the console for interruptions even when the
dropped iteration threshold passes.

## Monitoring

Use the [local monitoring commands](../README.md#local-monitoring). Keep one
run active at a time because the host runner publishes one shared metrics file.
Only k6 joins the additional internal telemetry network. The application stays
on its isolated test network. Grafana allows anonymous viewing and Prometheus
accepts writes, so keep both ports on loopback on a trusted local machine.

The runner tags k6 samples with a unique testid and compares the final HTTP
and iteration counters with the JSON report. For example, replace RUN with
the printed identifier and evaluate this near the end of the test in Prometheus.

```promql
sum by (operation, status) (last_over_time(k6_http_reqs_total{testid="RUN"}[5m]))
```

Inspect the JSON thresholds, interruptions and check counts as usual.
The dashboard splits cumulative latency percentiles by operation and status.
Do not average percentiles or infer a stable p99 from 40 reads. Rate panels
use 15-second windows and may omit single samples. The arrival panel uses
zero while VUs are reported if no drop counter is exported. Confirm in JSON.
The pinned k6 2.4.0 runtime warns that experimental-prometheus-rw is deprecated.
Evaluate OpenTelemetry before upgrading to k6 3 and revalidate the queries.

The host polls Docker stats for the two test containers without exposing the
Docker socket. Nginx serves the snapshot internally. Prometheus scrapes every
two seconds. Check all eight resource series and align peaks with setup,
login and steady reads. CPU is per core, memory and network counters are
rounded, and k6 network totals include telemetry. Short spikes can be missed
and repeated scrapes can read the same snapshot. To estimate monitoring
overhead, repeat comparable monitored and unmonitored runs in alternating
order. A single pair of runs with matching counts cannot quantify overhead.

## Planning higher concurrency

After monitoring is available, start with a bounded manual ramp on the
dedicated instance. Prepare accounts for peak concurrency and verify setup
timeouts before increasing VUs. Keep a low-load recovery period after the peak.
Record achieved request rates, HTTP 429 separately from 5xx, latency by
operation, generator headroom and application CPU and memory.

For example, ten VUs repeating three reads with a three-second pause could
approach 300 reads per 30 seconds from one IP. This exceeds the shared limit
of 100. Treat throttling as a rate-limit observation. A capacity claim needs
separate evidence of saturation. Review stop conditions before each ramp.

Keep the normal limiter for throttling tests. At 224c68d, NODE_ENV=test
raises several limits to one million but also changes JSON write timing and
database initialization in api/index.js. For a separate capacity experiment,
prefer a documented change to only the relevant limit in an isolated build.
Changing the application working tree alone does not affect git archive.
