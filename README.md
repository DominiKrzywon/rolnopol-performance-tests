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
Grafana and Prometheus will stay local.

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

## Editing a scenario

Read the [test plan](docs/TEST_PLAN.md) and [case catalog](docs/TEST_CASES.md).
Keep requests and expectations together in the entry point or shared journey. Export HTTP
functions from `tests/api/<domain>.api.ts`. Adjust load in the relevant suite options file.

See the [coding standards](docs/CODING_STANDARDS.md), [decision log](docs/DECISION_LOG.md)
and [project skills](docs/AGENT_SKILLS.md).

## Native k6 groups and checks

Each request runs in a named `group` with two checks for HTTP status and the business outcome. Health produces 10 checks and session smoke produces 176. A failed check records a metric and execution continues. The `checks` threshold requires all checks to pass. Registration failure stops setup and login failure skips protected requests for that VU. Inspect `root_group.groups` in the JSON summaries for details.
