# Performance test plan

## Stage 12.5 review

Run `node --test infrastructure/*.test.mjs` to check the published policy,
distinct holdout IDs, deltas and warning totals. Replay the three original
archives using the [offline command](RUNNING.md#offline-latency-comparison)
and compare parsed JSON with `docs/reports/baseline-validation.json`.
On a hosted failure check that `outcome.txt` identifies the failed step
and skipped workload. Keep failures outside warning-rate denominators.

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

## Transfer workload

Run [PERF-007](TEST_CASES.md#perf-007--transfer-funds) on a fresh instance.
Setup registers one isolated pair per VU, signs in each sender and funds
exactly one ROL per planned iteration. Each VU signs in both users and
checks the starting balances before sending its first transfer. Only the VU
holds its session tokens. Expect a zero sender balance and the full budget
on the recipient after the last transfer. Check each pair independently.

Use per-VU iterations with a four-minute scenario cap and one second between
transfers. The shared ledger queue can hold several writes, so financial
POSTs allow 30 seconds. Keep the default API limit. Even the largest profile
uses only 60 financial requests in total including funding and verification.
Avoid retries on ambiguous write outcomes. Recreate the instance on rerun.

Require all checks, zero HTTP failures and the exact operation counts.
Inspect `http_req_duration{operation:transfer}` for write latency. The
custom counter counts confirmed responses. Its built-in rate covers the
whole run. JSON `transferTps` divides the confirmed count by the interval
from the earliest first transfer start to the latest last completion,
including pacing. Missing or incomplete series yield null. Inspect final
balance checks before accepting the result. These short runs establish
workload behavior and provide no regression budget.

### Transfer write delay comparison

Compare the same transfer profile on separate instances with default
settings and the immediate Compose override. The default delay is 1000 ms
for users.json and financial.json and 15 ms for other JSON files. The
override selects zero across the app. Keep the ledger lock, API limits,
amounts, iterations and pacing fixed. Compare tagged latency and transfer
TPS. Short runs include a first burst and one fewer pause than transfers
per VU. They cannot establish maximum throughput.

## Purchase workload

Use the [case counts](TEST_CASES.md#perf-008-and-perf-009--buy-a-field).
Prepare fields and offers in setup. Each buyer has 25 ROL per planned
purchase. Sign in again inside each VU to keep tokens local. Verify initial
balances and distinct accounts. Use one fresh offer per iteration and
pause one second between iterations. Compare successful purchase durations
and JSON purchaseTps over the first-to-last purchase interval. Check final
balances and field ownership. The largest profile uses 88 API requests
plus 24 auth requests, each under its separate limiter.

The race profile uses one coordinating VU and two bearer tokens in a
single HTTP batch. Only those two requests accept a 404. Require the exact
unavailable-offer error, one matching purchase and positive overlap. Verify
that only the successful buyer owns the field, the other buyer retains
25 ROL and the seller receives 25 ROL. Check durations separately by status.

For HTTP durations A and B and enclosing batch time T (including 1 ms
rounding allowance), the lower bound on client overlap is max(0, A+B-T).
The upper bound on the start gap is T-min(A,B). These bounds describe
in-flight requests. Server scheduling requires separate instrumentation.

## Monitored write scaling

Use the [local runner](RUNNING.md#monitored-write-scaling) for PERF-007
and PERF-008. Keep the existing per-VU iterations, pacing, API limits and
account preparation. Compare two and four VUs within each operation.
Use fresh instances. Preserve the run ID, app and test revisions, resource
configuration and write delay alongside observations.

The local Compose override preloads a timing probe in the app process.
Measure time from the outer ledger call to entry (`waitMs`), time spent
inside the operation (`heldMs`) and cumulative time awaiting financial
JSON persistence inside that operation (`persistMs`). Persistence includes
debounce and file handling. It is part of held time. Count nested payments
under their outer operation. Exclude the initial funding records using
the tagged k6 funding count. Expect one record per iteration with four
financial writes on the pinned revision. Review the probe on app upgrades.

Reconcile request, iteration and successful transaction counters with
Prometheus. Require all eight Docker series and record peak CPU (percent of
one core) and memory (bytes) for both containers within the k6 transaction
window. The two-second sampling targets can miss bursts, especially in
immediate mode. Samples at the window boundary may reflect preparation.
Inspect the raw per-operation timings in `writes.json` and the tagged
HTTP duration in the k6 summary. The medians describe separate distributions.
Avoid adding them or attributing persistence time solely to disk latency.

## History volume

Use the [volume commands](RUNNING.md#history-volume-and-local-write-dashboard)
on fresh local instances. The volume-only preload seeds the first registered
account through the pinned financial service. Alternating 1 ROL credits and
debits followed by two 15 ROL credits preserve the starting balance. Assign
unique transaction IDs and ordered timestamps. Verify the fixture through
the public API before the first transfer. Keep JSON debounce at zero.

Each iteration reads the entire account and the first ten transactions,
then transfers 1 ROL. Pause 400 ms between iterations. All 95 financial
requests fit the 100-request window. Use the tagged measurement groups
to exclude balance validation and the final history check. Compare 30
samples per operation per run, body lengths in JavaScript string units,
ledger persistence and sampled app and generator memory. The history
grows during the run, so each size describes the initial state.
Repeat in reverse order to check for order effects.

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

Use the [local monitoring commands](RUNNING.md#local-monitoring). Keep one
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

## Bounded stress and spike

Run the [local profiles](RUNNING.md#local-stress-spike-and-recovery)
sequentially on fresh instances. Run `node --test infrastructure/pressure.test.mjs`
to verify the analyzer with synthetic samples. Use the same journey and
three-second pause as closed browsing. At low latency, each VU attempts
about 30 reads per 30 seconds. Expect the first 429 near four VUs. Limit
window alignment and bursts can move the first rejection across stages.

The [schedule](../tests/stress/schedule.ts) controls both k6 stages and
analysis boundaries. Prometheus labels refer to the phase at iteration
start. The report assigns reads by response completion in half-open windows
relative to k6 scenario start. A request can straddle a boundary. Compare
the raw observations for short stages because 15-second Grafana rates
may miss single samples. The dashboard percentiles accumulate per series,
including the phase label. Use the report for the time to recovery.

Keep all checks active. Validate registration, login, baseline, request
counts, check counts, peak VUs and telemetry. Reject unexpected statuses,
failed checks beyond the two per HTTP 429 and unconfirmed recovery.
Keep HTTP 429 in the HTTP failure count. Inspect baseline and hold phases
independently. The 30-second watchdog stops on more than 5% 5xx with at
least 20 samples after the first 30 seconds, three consecutive transport
failures, failed authentication or container memory above 85% of its limit.
Polling and output buffering can delay detection. Allow 90 seconds for setup,
10 seconds for VU retirement and 15 seconds for final iterations. The runner
allows the scheduled duration plus 120 seconds for the generator.

For each phase, compute p50, p95 and p99 by linear interpolation on HTTP
200 reads, pooled and per operation. Keep 429 p95 separate. Exclude setup
and login from read rates. A small sample makes p99 especially unstable.
For recovery, scan forward in one-second steps after the scheduled descent.
Report the start of the first 30-second window with at least 28 one-second
VU observations all at two, no failed checks or rejected reads, at least
90% of the same run's baseline accepted read rate and pooled successful
p95 at most 120% of baseline. Confirmation comes 30 seconds later. These
are exploratory criteria. A delayed recovery can reflect the limiter reset
or sampling noise. A null result means no qualifying window was observed.

### Sustained recovery

In phases.json, functionalSeconds marks the first 30-second window with
the required VU coverage, reads, no failed checks and only successful reads.
recoverySeconds also requires rate and latency. sustainedSeconds requires
every window from that offset through the end to pass, covering at least
60 seconds. Null means unconfirmed. passingWindows and totalWindows count
overlapping observations, not independent trials. These extra diagnostics
leave the existing pass criteria unchanged.

## Controlled API limit comparison

Run `npm run test:capacity` after the standard spike. The same spike
script attempts about 240 reads per 30 seconds at peak. The runner
extracts settings from the pinned revision, checks for the exact default
and mounts a copy with only RATE_LIMIT_MAX_REQUESTS set to 300 read-only
in the dedicated container. Verify the mounted value before k6 starts.
Keep NODE_ENV unchanged because test mode also changes JSON write timing
and database initialization. Require zero failed checks in this variant.
Compare accepted reads per second, status counts, successful latency and
sampled CPU and memory for both services. Further capacity claims require
separate evidence of saturation and repeated runs.

## Mixed workload pilot

Run the [three local conditions](RUNNING.md#mixed-workload-pilot) one at a
time. Reconcile [PERF-011 counts](TEST_CASES.md#perf-011--mixed-workload-pilot)
and inspect [comparison rules](MIXED_WORKLOAD.md#evidence-and-interpretation).
A successful run requires all checks, zero HTTP failures, zero dropped
iterations and every scheduled stream count. Preserve failed artifacts.
The runner also reconciles HTTP and iteration counts with Prometheus, verifies
eight Docker series and matches ledger records to business writes after
excluding funding. Use mix.json only after the runner succeeds.

Use the scenario and operation together for latency. The k6 account tag
alone includes balance verification. Compare the four original streams
across runs, excluding replacement reads. The pilot estimates sample counts
and verifies scheduling. Reserve conclusions about latency for repeated runs.

## Transfer breakpoint

Verify PERF-007 using the [fixed profiles](RUNNING.md#transfer-breakpoint).
Eight preallocated VUs schedule 30, 40, 50 or 60 transfers over 200 s.
An optional recovery phase adds 30 transfers. The pilot schedules 12
then six in two 40 s phases. Stop scheduling 100 ms before the boundary
to avoid an extra start. Allow 35 s for pending requests and 30 s per POST.
Each sender starts with 12 ROL. Select pairs round-robin by global start
index across phases. Check both balances for all eight pairs. Login counts
depend on VU assignment.

Estimate starts from client completion minus HTTP duration. Match serialized
ledger events by completion order. In each 40 s window compute outstanding
requests, successful latency percentiles and median ledger wait. Flag two
successive increases in outstanding work and median wait with completions
below demand. Inspect drops and generator limits before assigning cause.
The single-window pilot only validates the flow. See [Stage 11](STAGE_11.md).

## Soak calibration

Follow the [Stage 11 plan](STAGE_11.md). Apply the PERF-011 checks and
reject late business completions. Validate normal completion and simulate
resource loss, timeout and interrupt on separate local instances. Verify
the stop reason, retained samples and removal of the dedicated project.
Check the limits on both containers and the freshness of Docker memory
and k6 VU series. Polling, scrape timing and buffering delay detection.
A failed business check stops the run even below the 5xx budget.

Compute p50, p95 and p99 by linear interpolation on HTTP 200 durations per
stream. Use completion timestamps in half-open windows from the scheduled
start. Report late requests separately. Never average window percentiles.
Flag fewer than 100 successes with `sparseTail`. This is a sample-size
warning, not a statistical guarantee above 100. In particular 12 purchases
give a p99 very close to the slowest sale. Do not gate on p99.

## Stage 12 reference checks

Use the [full C instructions](RUNNING.md#full-c-reference-evidence).
Verify the [reference plan](STAGE_12.md#121--freeze-one-reference-workload)
against six streams, 600 business requests and 70 support requests.
The support traffic includes 14 registrations, 20 logins (four in setup,
ten in warm-up, two first-use replacement logins and four in teardown),
two funding operations, eight balance reads, 12 fields, 12 offers and two
ownership reads. Eight balance reads include an extra identity assertion.
Expect 670 requests, 610 iterations, 1,348 passing checks, no HTTP failures,
drops, late completions or failed thresholds and eight resource series.

Run `node --test infrastructure/*.test.mjs`. Verify raw run IDs, the
workload start marker, HTTP and check counts and the digest of the summary,
raw samples, mix and writes reports. A changed archive, missing evidence,
an incomplete cleanup or a guard stop prevents reference use. Preserve all
attempts. Validate runner cohorts separately before estimating variance.

## Stage 12 repeatability

Use the [repeatability procedure](RUNNING.md#full-c-repeatability).
Collect five sequential references across at least two sessions from one
clean revision. Check the original run ID and image ID on any supplemental
`runtime.json`. Require matching platform and ordered application image
layers, app revision, test revision, workload and analysis fingerprints,
container limits, monitoring and host configuration. Retain the original
image IDs. Missing layer evidence requires matching original IDs throughout.

Test outliers, a zero median, mismatched images, overlapping runs, reversed
session order, missing resource peaks and accidental inclusion of a sixth
run. For each endpoint sort the five p95 observations, take the middle
value, then take the middle absolute deviation from that median. Compare
the results to `baseline:stats` before rounding for display. Keep individual
run latencies, the measured peaks and telemetry gaps. A sample of five
provides a descriptive spread. Leave false alarm estimation to fresh data.

Check the manual workflow with actionlint. On an authorized hosted pilot
inspect the mounted report directory, CPU and memory headroom, eight
resource series, final manifest, cleanup and artifact contents. Keep the
hosted assessment pending until that evidence is available.
