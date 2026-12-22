# Rolnopol Performance Tests

A k6 and TypeScript project for testing a dedicated Rolnopol instance. Target only isolated local or CI environments.

See the [learning roadmap and current checkpoint](docs/ROADMAP.md) to resume work.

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

## Editing a scenario

Read the [test plan](docs/TEST_PLAN.md) and [case catalog](docs/TEST_CASES.md).
Keep requests and expectations together in the entry point or shared journey. Export HTTP
functions from `tests/api/<domain>.api.ts`. Adjust load in the relevant suite options file.

See the [coding standards](docs/CODING_STANDARDS.md), [decision log](docs/DECISION_LOG.md)
and [project skills](docs/AGENT_SKILLS.md).

## Native k6 groups and checks

Each request runs in a named `group` with two checks for HTTP status and the business outcome. Health produces 10 checks and session smoke produces 176. A failed check records a metric and execution continues. The `checks` threshold requires all checks to pass. Registration failure stops setup and login failure skips protected requests for that VU. Inspect `root_group.groups` in the JSON summaries for details.
