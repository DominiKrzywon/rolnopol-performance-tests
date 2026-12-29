# Running Rolnopol performance tests

Use dedicated local or CI instances only. Run one workload at a time.

[Local setup](#requirements) · [Browsing](#paced-browsing) · [Writes](#perf-007--transfer-funds) · [Mixed workload](#mixed-workload-pilot) · [Monitoring](#local-monitoring) · [GitHub Actions](#github-actions) · [Cloud export](#optional-grafana-cloud-export)

## Optional offline diagnosis

Use Node 26 on Windows with local Docker Desktop Linux containers (amd64,
cgroup v2). Close other containers first. Never run this alongside k6.
The [Stage 14 replay](STAGE_14.md) requires the original Stage 8 archives.
Ordinary tests and fixture checks need no AI installation.

One-time setup only, with internet access and about 3 GB of free storage.
Skip this step if the pinned image and weights are already installed.
The model is stored under ignored results. Keep it when cleaning reports.

```powershell
docker pull ghcr.io/ggml-org/llama.cpp@sha256:4224552e8c8a32dccb32d6344b54b28c1c473800d3946449ed1c4c10eb44a7b1
New-Item -ItemType Directory -Force results/ai
curl.exe -fsSL --limit-rate 12M -o results/ai/Qwen3-4B-Q4_K_M.gguf 'https://huggingface.co/Qwen/Qwen3-4B-GGUF/resolve/bc640142c66e1fdd12af0bd68f40445458f3869b/Qwen3-4B-Q4_K_M.gguf'
```

Run either command offline. The second includes the raised-limit control.

```powershell
npm run ai:explain -- spike-1798197334735
npm run ai:explain -- spike-1798197334735 capacity-1798197613354
```

Read the table first. Inspect the latest `analysis.json` in
`results/ai/<run-id>/` or `results/ai/pair/`. A successful command can
still report skipped or rejected assistance. Only `accepted` indicates
a validated selection, which may be an abstention. The model chooses
from reviewed responses. Node renders the prose and numbers.
Keep a copy before repeating a measurement.

The fixed Docker Desktop pipe ignores remote contexts. Node streams and
verifies the model SHA-256 before launch. The container checks network
isolation, CPU and memory limits before inference. It has no project
mount and sees only read-only weights and
the numeric prompt. No model download or cloud fallback occurs at runtime.
Allow 90 seconds for generation and 150 seconds for the Docker run.
If cleanup reports `check-container`, inspect `docker ps` for
`rolnopol-local-assistant` before retrying.

### Offline evaluation

Use the same installed image and local model. No k6 archives are needed.
Run one command at a time. Development sends one six-row batch.
Evaluation sends the same synthetic six-row batch three times in sequence.

```powershell
npm run ai:evaluate -- development
npm run ai:evaluate -- evaluation
```

Inspect `results/ai/development.json` or `results/ai/evaluation.json`.
Each command replaces the previous file for that split. Archive it before
repeating. Check `complete` before interpreting the scores. Invalid output
earns no correct decisions. Runtime failures stop the sequence. A null
agreement count means three attempts were unavailable. Results are
experimental and have no effect on k6, CI or the baseline policy.
See the [pilot report](reports/local-ai.md) for scores and limitations.

## Requirements

- Node.js 26 and npm
- Docker with a running engine

## Infrastructure tests

Run `npm run test:infra` with Node.js 26 to execute the same
`infrastructure/*.test.mjs` suite as CI. It runs offline without Docker or
Rolnopol. Use `node --test infrastructure/monitor.test.mjs` for one module.

- Unit tests pass in-memory examples to functions such as the latency
  calculator, telemetry checks and stop rules.
- Integration tests exercise multiple modules or the filesystem. For
  example, the portfolio tests rebuild a temporary report index and
  the baseline tests check archived files for inconsistencies.

The k6 entry points in `tests/**/*.test.ts` exercise the application.
They require the dedicated environment described below.

## Keeping local results organized

Keep named run directories in `results/monitor/` and the holdouts used by
the offline comparison at their documented paths. Before repeating a test
that overwrites a report, copy the previous files to
`results/archive/<review-or-date>/`. Store ad hoc logs and screenshots
there too. Keep this archive local. Older JSON summaries may include
setup accounts. The runner recreates `results/build/rolnopol.tar` from the
pinned application revision on each run.

## Verify the toolchain

```powershell
npm ci
npm run lint
npm run format:check
npm run typecheck
docker run --rm --mount "type=bind,source=$($PWD.Path),target=/workspace,readonly" grafana/k6:2.4.0 run /workspace/src/k6-runtime.ts
```

The k6 script runs one virtual user and one iteration without making HTTP requests. It verifies the TypeScript runtime inside the pinned k6 image.

## PERF-001 — Application health check

Start Docker Desktop with Linux containers. Keep a Git clone of Rolnopol at
`../rolnopol-app/rolnopol` or set `ROLNOPOL_REPO` to its absolute path.

```powershell
npm run test:smoke
```

The runner builds Rolnopol 1.128.0 from commit `224c68d` using Git archive.
Compose starts the application on an internal network and waits for readiness.
One k6 virtual user requests `GET /api/v1/healthcheck` five times with a one-second
pause after each request. All five iterations must finish, all HTTP requests must
succeed, and each response must return HTTP 200 and a healthy JSON payload.

Compose removes the containers and network after execution. Each run writes
`results/smoke/report.html` and `results/smoke/summary.json`. Run one test at a
time in this checkout because the report paths are shared.

## PERF-002 to PERF-006 — Authenticated browsing

Run `npm run test:session` with the same prerequisites as PERF-001.

The setup function registers four accounts. Each virtual user logs in once and
keeps its own bearer token for five iterations. Every iteration reads the
profile, marketplace offers, financial account and transaction history, with no added delay.

Expect 20 iterations and 88 HTTP requests including registration.
Checks verify the session, profile ownership, the offers array and a finite
numeric balance (including zero). History must return an array, which may be empty. Thresholds require
all checks to pass, zero HTTP failures, 20 completed iterations, four logins,
20 reads each of profile, offers, financial account and transaction history. The operation tags distinguish
these requests from setup traffic.

Open `results/smoke/session.html` for the dashboard or inspect
`results/smoke/session.json` for counters and threshold results.

## PERF-007 — Transfer funds

Run one profile at a time against the dedicated local Compose instance.

```sh
npm run test:transfer
npm run test:transfer -- small
npm run test:transfer -- concurrent
```

The default smoke profile sends five transfers from one sender. Small and
concurrent use two and four independent pairs with ten transfers each.
Each run replaces its own `results/stateful/transfer-<profile>.json` and
HTML dashboard. Read `transferTps` in JSON and the tagged transfer latency
alongside the [workload definition](TEST_PLAN.md#transfer-workload).

For a controlled comparison, run `npm run test:transfer:immediate -- small`
or `npm run test:transfer:immediate -- concurrent`. The dedicated app uses
`JSON_DB_WRITE_DEBOUNCE_MS=0` for all JSON files. The reports have a separate
`-immediate` suffix. Keep the same profile when comparing configurations.

## PERF-008 and PERF-009 — Field purchases

Run one command at a time. Each run creates a dedicated app and writes
`results/stateful/purchase-<profile>.json` and an HTML dashboard.

```sh
npm run test:purchase
npm run test:purchase -- small
npm run test:purchase -- concurrent
npm run test:purchase -- race
```

The default smoke profile buys three fields. Small and concurrent buy
five per VU. Race sends two parallel buyer requests for the same field.
See the [purchase workload](TEST_PLAN.md#purchase-workload) for timing
and ownership checks.

## Monitored write scaling

Start local monitoring with `npm run monitoring:up`. Run each experiment
separately. Choose `transfer` or `purchase`, then `small` (two VUs) or
`concurrent` (four VUs), followed by `default` or `immediate`.

```sh
npm run test:writes -- purchase small default
npm run test:writes -- purchase concurrent default
npm run test:writes -- purchase small immediate
npm run test:writes -- purchase concurrent immediate
```

The runner prints the run ID and directory under `results/monitor/`.
Inspect the k6 JSON and HTML for HTTP timing and business throughput.
`writes.json` contains ledger timings and sampled CPU and memory peaks.
See the [measurement method](TEST_PLAN.md#monitored-write-scaling).

## History volume and local write dashboard

Start `npm run monitoring:up`, then run one size at a time.

```sh
npm run test:volume -- 10
npm run test:volume -- 100
npm run test:volume -- 1000
npm run test:volume -- 5000
```

Each run starts with the selected sender history and 30 ROL. One VU
repeats an account read, a ten-entry history page and a 1 ROL transfer
30 times. See [volume methodology](TEST_PLAN.md#history-volume).

Both `test:volume` and `test:writes` print the live link to
[Writes and data volume](http://127.0.0.1:3001/d/rolnopol-writes/writes).
For older results select the time range first, then choose the Run ID
from `results/monitor/`. The p50 and p95 charts follow k6 export windows.
Use the tagged JSON summary for full-run percentiles and `writes.json`
for ledger timings and resource peaks. See the [Stage 9 report](reports/stateful-workflows.md).

## Paced browsing

Run `npm run test:load` with the same local Docker prerequisites as smoke.
The runner creates a dedicated app and writes `results/load/browsing.json`
and `results/load/browsing.html`. Archive both before repeating a run.

Two VUs repeat PERF-003 through PERF-005 for one minute after signing in
once each. Each VU sleeps three seconds after each round. The model is a
first experiment with assumed pacing. See the [test plan](TEST_PLAN.md)
for how to interpret the measured rate.

Run `npm run test:arrival` separately to schedule two iterations every three
seconds for one minute. Compare `results/load/arrival.json` and
`results/load/arrival.html` with the browsing reports. Both runs use the
same three reads. The arrival executor controls pacing without a final sleep.

## Transfer breakpoint

Start Docker and local monitoring. Run one level at a time on a dedicated
local instance. The pilot takes about four minutes including data setup.

```sh
npm run monitoring:up
npm run test:breakpoint -- pilot
npm run test:breakpoint -- 3
```

Inspect the printed directory under `results/monitor`. Read
`breakpoint-analysis.json`, `writes.json` and the k6 summary. Check the
Writes dashboard. Review each run before escalating from 3 to 4, 5 and 6
starts per 20 seconds. Stop at a candidate, a failed check or dropped work.
Repeat the preceding and candidate levels on fresh instances. Append
`-recovery` to a level (for example `5-recovery`) to observe 0.15/s on
the same instance after a 35 s drain. Compare with level 3.
After a stop, inspect stop.json and partial samples. Treat settlement as
unknown and investigate before starting another run.

## Soak calibration

For Stage 11.2 start local monitoring and run the ten-minute pair.
The runner starts C then B on fresh instances and stops on failure.
Save both printed IDs and review the results before extending duration.

```sh
npm run monitoring:up
npm run test:soak:pair -- 10m
```

For Stage 11.3 run `npm run test:soak:pair -- 30m` followed by
`npm run test:soak:pair -- 30m bc` after reviewing the first pair.
To run one profile use `npm run test:soak -- 10m-b` with the desired
duration and variant. Allow extra time for setup and cleanup.

Start local monitoring. Run these commands individually and inspect the
first result before continuing. Use only a dedicated local instance.

```sh
npm run monitoring:up
npm run test:soak -- full-c
npm run test:soak -- full-b
```

For a 50 s rehearsal use `c` or `b`. The two `full-` profiles schedule
300 s each plus setup, warm-up and verification. Each service under test
(app and generator) gets 2 CPUs and 512 MiB. Keep monitoring running.
Check the printed run directory under `results/monitor/soak-mixed-*`.
On a guard stop inspect `stop.json` and partial samples. Treat settlement
as unknown. Do not retry individual payments. Investigate before rerunning
on a fresh instance. Check for leftover project containers and networks
after a forced termination.

On the Mixed workload dashboard select **Latency** to switch between p95
and p99. The panels display k6 export windows. Use `mix.json` for raw-sample
percentiles per stream across the entire run and in five-minute windows.
See the [calibration criteria](TEST_PLAN.md#soak-calibration).

## Full C reference evidence

Only `npm run test:soak -- full-c` captures the Stage 12 manifest.
Use the [soak calibration setup](#soak-calibration) and a fresh dedicated
app. Keep one monitoring stack running and execute one workload at a time.
Do not edit the checkout during a reference run.

For a reference series, set a session label and increment the order for
each attempt. Use a new label after restarting a session. In PowerShell:

```powershell
$env:BASELINE_SESSION = 'local-01'
$env:BASELINE_ORDER = '1'
npm run test:soak -- full-c
```

Defaults are `pilot` and `1`. The session label is descriptive. A dirty
checkout produces a pilot even when all checks pass. Only a clean checkout
can produce a valid reference. An interrupted or failed run may leave an
incomplete or invalid manifest. Inspect logs and any `stop.json` before
starting another run. Keep the entire printed run directory.

Verify one archive offline by passing its printed directory. For example,
to check the latest full C run in PowerShell:

```powershell
$run = Get-ChildItem results/monitor -Directory -Filter 'soak-mixed-full-c-default-*' |
  Sort-Object Name -Descending | Select-Object -First 1
npm run baseline:verify -- $run.FullName
```

Pass multiple directories separated by spaces to check compatibility.
The verifier rejects pilots, duplicate IDs or session positions and changes
in controlled inputs across a series. A single pilot can be verified on
its own. This command makes no latency decision.

An incomplete Docker byte reading identifies the service and field. A
failed poll skips the snapshot. Inspect `telemetry.missedPolls`,
`incompleteBytes`, `lastIncomplete` and `maxGapMs` in `manifest.json`.
The gap measures observed telemetry age during guard checks. It is not a
count of lost Prometheus samples. The 30-second freshness guard still applies.

## Full C repeatability

Pin a clean checkout for **all** measurements, including later holdouts.
Keep results outside tracked files. Start monitoring once and run full C
sequentially. Use three attempts in the first session and two in the
second, reviewing the first session before continuing. Record every attempt
and investigate any stop. The five references must be distinct, valid and
comparable. Hold back any validation runs until the reference is frozen.

To reproduce the first series after the analysis code has been added,
pass the five printed archive directories explicitly. The following
PowerShell example reads IDs from the versioned report and expects local
archives under `results/monitor`:

```powershell
$series = Get-Content docs/reports/baseline-full-c.json -Raw | ConvertFrom-Json
$dirs = $series.runs | ForEach-Object { Join-Path results/monitor $_.run }
npm run baseline:verify -- @dirs
npm run --silent baseline:stats -- @dirs
```

The second command prints JSON to standard output. Review before storing
a new series. It reports the median and median absolute deviation (MAD)
across five per-run p95 values, along with resource peaks and run order.
The verifier uses the platform and ordered filesystem layer digests for
the application alongside pinned app, Dockerfile and Compose inputs.
Rebuilds can change the image config and index even with cached layers.
Keep the original image IDs for audit. If no layer evidence exists, the full
image ID must match. Never mix the two identity methods. Preserve
`runtime.json` alongside the original archives from the first series.

Current runs capture application layers in the manifest. For later
holdouts measured with the original `7efcfc8` checkout, use the newer
analysis checkout to run `npm run baseline:verify -- --capture-runtime <directory>`
after each clean run, before Docker rebuilds the next image. This opt-in
mode inspects the exact local image ID and writes a new `runtime.json`.
It refuses to overwrite existing evidence. Ordinary verification stays offline.

The [manual hosted workflow](../.github/workflows/baseline.yml) runs
one full C profile per dispatch on Ubuntu. It requires Actions minutes.
It has no push, PR or scheduled trigger. It keeps evidence for 14 days
and uses local monitoring without cloud export or Pages. Download the
archive and verify it offline before collecting more data. Analyze hosted
workers separately and check hardware and runtime compatibility first.

## Offline latency comparison

Run the comparator from the analysis checkout. Pass one or more fresh
full C archive directories measured on the pinned test revision 7efcfc8.
For the original local validation session use PowerShell:

```powershell
$validation = Get-Content docs/reports/baseline-validation.json -Raw | ConvertFrom-Json
$dirs = $validation.runs | ForEach-Object { Join-Path results/holdout-12/results/monitor $_.run }
npm run --silent baseline:compare -- @dirs
```

The command verifies the reference digest and archive evidence offline.
Invalid or incompatible inputs produce exit code 1. Warnings are advisory.
The summary counts only evaluated runs. A null minimum disables warnings
for that stream. Keep each reviewed rule paired with its reference and
use new holdouts after any tuning.

### Reviewing a warning

Check session order, telemetry gaps, resource peaks and offer size.
Repeat the unchanged control on a fresh instance before investigating
an application change. Preserve the original archive. For a failed hosted
job inspect `outcome.txt`, then the log for the first failed step.
An outcome file alone provides no latency evidence.

## Mixed workload pilot

Start local monitoring and run one condition at a time. Each command creates
a fresh dedicated app. Allow about three minutes per condition including
data preparation, 50 seconds of scheduled traffic and verification.

```sh
npm run monitoring:up
npm run test:mixed -- a
npm run test:mixed -- b
npm run test:mixed -- c
```

A schedules the base reads. B adds writes. C adds the same number of profile
reads instead. In the printed directory under `results/monitor/`, open
`mix.json` for traffic shares and HTTP 200 latency, `writes.json` for ledger
and resource samples, and the HTML and JSON reports for k6 checks.
Keep raw `samples.jsonl` local. See [verification](TEST_PLAN.md#mixed-workload-pilot).

### Watch mixed traffic live

Open the first printed [Mixed workload](http://127.0.0.1:3001/d/rolnopol-mixed/mixed-workload)
link for a live view with the run ID, start time and five-second refresh.
The second link freezes the time range after verification. For older runs
set the time range first, then select Run. Keep the entire run in view.

Allow about 80 seconds for setup and reader authentication. CPU and VUs
can appear before business traffic. Compare Planned share and Actual share
by scenario name. Base read RPS should approach 1.86 after the first 30 s.
In B, look for write completions alongside the read p95 charts. In C,
extra reads replace writes. Empty write charts are expected in A and C.
HTTP failures include support calls. A zero fallback for dropped starts
or failures requires an HTTP sample. Confirm the final counts in k6.

The rate charts use differences between exported HTTP 200 counters over
30 seconds. A write completion marks an HTTP response, not the full
in-flight interval. Use the final business checks for settlement.
Latency shows short k6 export windows. Use mix.json for full-run p95.
The pilot is too short to show a stable rate for rare purchases.

### Five-minute comparison

With monitoring running, use `npm run test:mixed -- full-a`, then full-b
and full-c. Repeat in B/C/A and C/A/B order. Budget about one hour.
Keep the machine awake. Record each successful test ID and retain failed
attempts separately. See the [analysis command](reports/mixed-workload.md#reproduction).

## Local stress, spike and recovery

Run one command at a time with the same Docker prerequisites as smoke.
Both profiles require local monitoring. The aliases run
`test:monitor -- stress` and `test:monitor -- spike` respectively.

```powershell
npm run monitoring:up
npm run test:stress
npm run test:spike
```

Both use eight setup accounts and repeat the three paced browsing reads.
Stress holds 2, 3, 4, 6 and 8 VUs for one minute each with 15-second
transitions. Spike goes from 2 to 8 in one second and holds for one minute.
Both return to 2 for two minutes. Budget 8m15s and 4m02s respectively
plus setup, final iterations and cleanup.

Open `results/monitor/<testid>/phases.json` for HTTP 200 latency in
milliseconds, accepted reads per second, rejected reads, 5xx and recovery.
The HTML and k6 summary include authentication and all failed checks.
The default API limit can produce HTTP 429 and failed checks during overload.
See the [verification rules](TEST_PLAN.md#bounded-stress-and-spike)
before interpreting the exit code. Keep raw `samples.jsonl` local.
These profiles run locally. Use the optional Cloud commands below to forward
metrics from a new run. Manual load in CI still supports load and arrival only.

After recording the standard spike, run `npm run test:capacity` locally
for a controlled comparison. It repeats the same spike with only the
dedicated container's API allowance raised from 100 to 300 per 30 seconds.
The `capacity-<testid>` directory retains the spike script's filenames.
This tests whether the default limit constrains throughput at eight VUs.
It does not establish maximum capacity.
Review the [local measurements and limitations](reports/stress-and-spike.md).

## Local monitoring

Start Docker Desktop. You can start the dashboards without the application.
To populate them, follow the [Rolnopol setup](#perf-001--application-health-check)
and run one workload at a time.

```powershell
npm run monitoring:up
npm run test:monitor
npm run test:monitor -- arrival
```

After `npm run monitoring:up`, open these addresses on the machine running Docker.
Each installation has its own data. A fresh installation starts empty.

| Service    | Local address                               |
| ---------- | ------------------------------------------- |
| Grafana    | `http://127.0.0.1:3001/d/rolnopol/rolnopol` |
| Prometheus | `http://127.0.0.1:9090/query`               |

Follow the printed Grafana link to zoom in on the test. For older runs,
set the time range first, then select **Run**. Zoom to about 95 seconds around
a one-minute test. The 22-panel dashboard opens with six summary values.
Peak HTTP rate uses the highest sampled 15-second rate. Highest read p95
selects the largest final p95 across profile, offers and financial account
series. The table shows each operation and HTTP status separately. The
30-day request panel includes all runs. For stress, spike and capacity,
use the [pressure dashboard](http://127.0.0.1:3001/d/rolnopol-pressure/rolnopol).
Choose **Table phase** to isolate a stage such as hold-8. Charts retain
the whole run. All includes unphased setup. Separate tables show 200,
429 and authentication with one row per phase, operation and HTTP status.
Percentiles are in milliseconds. An empty 429 table means no matching samples.

Prometheus stores samples for 30 days in the local Docker volume.
Each run gets its own JSON and HTML in `results/monitor/<testid>/`.
Use `npm run monitoring:down` to stop the stack and retain the metrics volume.
The ordinary smoke and load commands work independently of monitoring.
See the [verification notes](TEST_PLAN.md#monitoring) for interpretation.

## GitHub Actions

The [CI workflow](../.github/workflows/ci.yml) runs on pull requests and pushes to
`main`. Node.js 26 installs dependencies with `npm ci` and runs TypeScript,
ESLint and Prettier. Only a passing quality job starts the [k6 job](../.github/workflows/k6.yml).
It checks out the [pinned app](../infrastructure/app.mjs) and runs health and
session sequentially on fresh, isolated Compose instances. A failed health
step skips session.

For a [manual run](../.github/workflows/load.yml), choose **Actions → Manual load →
Run workflow**. Select `load` for closed browsing or `arrival` for scheduled starts.
Both [profiles](#paced-browsing) run for one minute with at most two VUs.
The workflow accepts no external target.

Open the run summary for environment details, counts and failed thresholds.
Download the `k6-<profile>-<run ID>-<attempt>` artifact within 14 days to inspect
the HTML, JSON and `environment.txt`. Failed runs retain available reports.
Missing reports, missing thresholds and inconsistent counts fail verification.

| Smoke test | Iterations | HTTP requests | Expected passing checks |
| ---------- | ---------: | ------------: | ----------------------: |
| Health     |          5 |             5 |                      10 |
| Session    |         20 |            88 |                     176 |

These are [expected counts](TEST_CASES.md) for a successful run. Smoke tests verify correctness. They do not establish capacity or latency baselines.

### GitHub Pages reports

1. In **Settings → Pages → Build and deployment**, select **GitHub Actions** as the source.
2. In **Actions → Manual load**, select `main`, choose a workload and check
   **Publish successful report to public GitHub Pages**. Publication defaults
   to off. [Cloud export](#optional-grafana-cloud-export) is independent.
3. Open the **github-pages** deployment URL after the publish job succeeds.
   Filter by workload and compare cards with matching runner resources and
   monitoring settings. **Open k6 report** opens the interactive dashboard.

The workflow retains the index, interactive HTML and selected metrics under
`report-history` beyond the 14-day artifact retention period. Each report has
a stable path at `runs/<run-id>-<test-attempt>/report.html`. The original
JSON, environment file and cloud run ID stay in the Actions artifact.
Publication checks the k6 HTML template and metadata against reviewed
fingerprints in [pages.mjs](../infrastructure/pages.mjs). Review changes to the
dashboard, metric names, tags and thresholds before updating those fingerprints.

If deployment fails after the history commit, verify the Pages source and run
**Actions → Redeploy report history → Run workflow** on `main`. This rebuilds
the portfolio from the main template and the retained reports in
`report-history`. The staging directory contains only the generated index
and the existing runs. This path leaves history untouched and requires no
new k6 run, Actions artifact or cloud credentials.

To preview the same build locally, use a fresh directory under
`results/` and run the following from the repository root in PowerShell.

```powershell
git fetch origin report-history
New-Item -ItemType Directory results/portfolio
git -c core.autocrlf=false archive --output=results/portfolio/history.tar origin/report-history runs
tar -xf results/portfolio/history.tar -C results/portfolio
node --input-type=module -e "import {buildIndex} from './infrastructure/portfolio.mjs'; buildIndex('results/portfolio')"
```

Open `results/portfolio/index.html`. If a template change breaks the site,
restore the last verified template and renderer on main, then run Redeploy
report history again. Removing a published run requires removing
its directory from the history branch and rebuilding the index. Earlier Git
commits can still contain that report.

## Optional Grafana Cloud export

Only explicit cloud runs forward metrics. The local dashboards, automated smoke
tests and ordinary load profiles work without a cloud account. A cloud run starts
a separate Prometheus on `127.0.0.1:19090` and removes it on completion. It does
not upload historical data or populate the local 30-day dashboard.

1. In [Grafana Cloud Metrics](https://grafana.com/docs/grafana-cloud/send-data/metrics/metrics-prometheus/),
   get the Prometheus remote write URL, numeric instance ID and a token scoped
   to `metrics:write` for this stack. Use a separate token for CI.
2. For GitHub Actions, go to **Settings → Secrets and variables → Actions**.
   Add repository variables `GRAFANA_METRICS_URL` and `GRAFANA_METRICS_USER`.
   Store `GRAFANA_METRICS_TOKEN` as a repository **secret**. Run **Manual load**
   on `main` with cloud export checked. The artifact includes `cloud-run.txt`.
3. For local runs, supply the same three names as process environment variables
   from a secret manager. Run `npm run test:cloud` or `npm run test:cloud -- arrival`.
   Use a recent Docker Compose with support for `!override`, inline configs and
   environment-backed secrets. Archive `results/load/` before reusing a profile.
4. Run `npm run dashboard:cloud`. In Grafana Cloud, import
   `results/rolnopol-cloud.json` for the overview and
   `results/rolnopol-pressure-cloud.json` for the pressure dashboard.
   For each import select your hosted Prometheus data source,
   set the time range and choose the printed test ID under **Run**.

For pressure profiles, choose one command per run after setting the same
three environment variables. The runner starts its own Prometheus.

```powershell
npm run test:cloud -- stress
npm run test:cloud -- spike
npm run test:cloud -- capacity
```

Only capacity mounts the raised API limit. Each profile targets the dedicated
local app. Find HTML, k6 JSON, raw samples and recovery analysis under
`results/cloud/<testid>/`. Only selected metrics leave the local stack.
Select the printed Run and Table phase = hold-8 for peak results.
The capacity profile uses the spike script and report filenames.
Verify the HTTP total in Explore against the local JSON after each run.

The [export rules](../compose.cloud.yaml) forward selected k6 metrics and Docker
resource samples. URL and request name labels are excluded. The runner checks
local counter agreement and the sender queue. Confirm receipt using [Grafana Builder](#explore-in-builder-mode).

Each run creates new series. Check [plan limits](https://grafana.com/pricing/)
before repeated exports. Compare cloud-enabled runs separately because
forwarding and resource sampling add overhead.

## Explore in Builder mode

Open **Explore** in Grafana Cloud, choose the Prometheus source for your stack
and select **Builder**. Set the time picker to include both runs and end shortly
after them. Choose **Options → Type → Instant** for final values.

1. Select **Metric → k6_http_reqs_total**. Leave **Label filters** empty to compare runs.
2. Add **Operations → Last over time** with a range covering both runs, such as
   **1h**. Add **Sum by → testid** and click **Run query**. Compare each total
   with the HTTP request count in its JSON report.
3. Choose **Label filters → operation → = → profile** to count profile reads.
   Use **+** to add **testid → = →** the printed run ID to isolate one run.
4. For latency, start a fresh query with **Metric → k6_http_req_duration_p95**.
   Filter by **operation = profile** and select **Last over time** for the final
   cumulative p95 per series in seconds. Keep percentiles separate. The dashboard
   converts read latency to milliseconds.

## Editing a scenario

Read the [test plan](TEST_PLAN.md) and [case catalog](TEST_CASES.md).
Keep requests and expectations together in the entry point or shared journey. Export HTTP
functions from `tests/api/<domain>.api.ts`. Adjust load in the relevant suite options file.

See the [coding standards](CODING_STANDARDS.md), [decision log](DECISION_LOG.md)
and [project skills](AGENT_SKILLS.md).

## Native k6 groups and checks

Each request runs in a named `group` with two checks for HTTP status and the business outcome. Health produces 10 checks and session smoke produces 176. A failed check records a metric and execution continues. The `checks` threshold requires all checks to pass. Registration failure stops setup and login failure skips protected requests for that VU. Inspect `root_group.groups` in the JSON summaries for details.
