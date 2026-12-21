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
