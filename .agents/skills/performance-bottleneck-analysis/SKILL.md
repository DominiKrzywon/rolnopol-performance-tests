---
name: performance-bottleneck-analysis
description: Investigate suspected Rolnopol bottlenecks using recorded k6 phases, status codes, ledger waits and application or generator telemetry.
---

# Investigate a bottleneck

Use existing reports first. Locate the run ID, time window and workload in the [test plan](../../../docs/TEST_PLAN.md). Match telemetry by run and phase. A whole-run maximum cannot explain an individual slow request.

1. Reconcile scheduled starts, actual requests, successful business outcomes and HTTP status counts. Use successful-read latency alongside rejection latency. A fast 429 can lower the aggregate p95.
2. Check generator headroom, dropped starts and the app's CPU and memory against their separate limits. Missing telemetry leaves saturation unresolved. For writes compare ledger wait, hold time and settled throughput. For recovery separate the first passing window from sustained recovery.
3. Rank plausible mechanisms by direct evidence. State one observation against each and one discriminating experiment. A limit change with fixed demand tests throttling. It does not measure maximum backend capacity.

Cite the run, phase and field for every material number. Use the [spike](../../../docs/reports/stress-and-spike.md) and [write scaling](../../../docs/reports/write-scaling.md) reports only as precedents. Propose a bounded local control without starting it during diagnosis.
