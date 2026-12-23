# Rolnopol Performance Tests

A k6 and TypeScript project for testing a dedicated Rolnopol instance. Target only isolated local or CI environments.

Explore the [monitoring screenshots](#monitoring-preview),
[run the health check](#perf-001--application-health-check) or review the
[implementation plan](docs/ROADMAP.md#stage-7-implementation-plan).

## GitHub Actions

The [CI workflow](.github/workflows/ci.yml) runs on pull requests and pushes to
`main`. Node.js 26 installs dependencies with `npm ci` and runs TypeScript,
ESLint and Prettier. Only a passing quality job starts the [k6 job](.github/workflows/k6.yml).
It checks out the [pinned app](infrastructure/app.mjs) and runs health and
session sequentially on fresh, isolated Compose instances. A failed health
step skips session.

For a [manual run](.github/workflows/load.yml), choose **Actions → Manual load →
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

These are [expected counts](docs/TEST_CASES.md) for a successful run. Smoke tests verify correctness. They do not establish capacity or latency baselines.

### Planned GitHub Pages reports

Once CI reports are verified, the plan is to publish selected interactive k6
HTML reports automatically from successful runs on `main`. Visitors will be able
to browse run history and compare similar workloads without installing Docker.
The local Grafana and Prometheus services stay private. [Cloud export](#optional-grafana-cloud-export) is opt-in.

## Monitoring preview

These screenshots show real local runs. View them here on GitHub or
[run the monitoring stack locally](#local-monitoring) to explore your own data.

![Grafana showing API latency percentiles and request totals for four runs](docs/images/grafana.png)

<details>
<summary>Compare profile p95 across four runs in Endpoint Explorer</summary>

![Prometheus Endpoint Explorer showing profile p95 by test run](docs/images/endpoints.png)

</details>

## Requirements

- Node.js 26 and npm
- Docker with a running engine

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

## Paced browsing

Run `npm run test:load` with the same local Docker prerequisites as smoke.
The runner creates a dedicated app and writes `results/load/browsing.json`
and `results/load/browsing.html`. Archive both before repeating a run.

Two VUs repeat PERF-003 through PERF-005 for one minute after signing in
once each. Each VU sleeps three seconds after each round. The model is a
first experiment with assumed pacing. See the [test plan](docs/TEST_PLAN.md)
for how to interpret the measured rate.

Run `npm run test:arrival` separately to schedule two iterations every three
seconds for one minute. Compare `results/load/arrival.json` and
`results/load/arrival.html` with the browsing reports. Both runs use the
same three reads. The arrival executor controls pacing without a final sleep.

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

| Service           | Local address                                   |
| ----------------- | ----------------------------------------------- |
| Grafana           | `http://127.0.0.1:3001/d/rolnopol/rolnopol`     |
| Endpoint Explorer | `http://127.0.0.1:9090/consoles/endpoints.html` |
| Prometheus        | `http://127.0.0.1:9090/query`                   |

Follow the printed Grafana link to zoom in on the test. For older runs,
set the time range first, then select **Run**. The first four panels show
the latest read percentiles in the window. Registration and login use a
separate scale. The 30-day request panel includes all runs.

Open Endpoint Explorer
directly or use **Explore endpoints** in Grafana. Choose an endpoint, a run
and a metric. **Refresh** discovers new runs. **Open in Prometheus** shows
the generated query. Bookmark the current URL to keep the selection.
Only operations exported by monitored tests appear. Each percentile is the
latest cumulative value per series in the window, shown in milliseconds.

In Prometheus, enter the following in **Query**
and press **Execute** in table mode to see totals from the last 30 days.

```promql
sum by (testid) (last_over_time(k6_http_reqs_total[30d]))
```

Prometheus stores samples for 30 days in the local Docker volume.
Each run gets its own JSON and HTML in `results/monitor/<testid>/`.
Use `npm run monitoring:down` to stop the stack and retain the metrics volume.
The ordinary smoke and load commands work independently of monitoring.
See the [verification notes](docs/TEST_PLAN.md#monitoring) for interpretation.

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
   `results/rolnopol-cloud.json`, select your hosted Prometheus data source,
   set the time range and choose the printed test ID under **Run**.

The [export rules](compose.cloud.yaml) forward selected k6 metrics and Docker
resource samples. URL and request name labels are excluded. The runner checks
local counter agreement and the sender queue. Confirm receipt in Grafana Explore
by replacing `RUN` in the query below and comparing the result with
`metrics.http_reqs.values.count` in the JSON report.

```promql
sum(last_over_time(k6_http_reqs_total{testid="RUN"}[1h]))
```

Each run creates new series. Check [plan limits](https://grafana.com/pricing/)
before repeated exports. Compare cloud-enabled runs separately because
forwarding and resource sampling add overhead.

## Editing a scenario

Read the [test plan](docs/TEST_PLAN.md) and [case catalog](docs/TEST_CASES.md).
Keep requests and expectations together in the entry point or shared journey. Export HTTP
functions from `tests/api/<domain>.api.ts`. Adjust load in the relevant suite options file.

See the [coding standards](docs/CODING_STANDARDS.md), [decision log](docs/DECISION_LOG.md)
and [project skills](docs/AGENT_SKILLS.md).

## Native k6 groups and checks

Each request runs in a named `group` with two checks for HTTP status and the business outcome. Health produces 10 checks and session smoke produces 176. A failed check records a metric and execution continues. The `checks` threshold requires all checks to pass. Registration failure stops setup and login failure skips protected requests for that VU. Inspect `root_group.groups` in the JSON summaries for details.
