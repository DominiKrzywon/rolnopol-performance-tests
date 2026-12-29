---
name: analyzing-quality-metrics
description: Interpret k6 JSON summaries, failures and differences between Rolnopol runs.
---

# Reconcile a k6 run

Follow [project guidance](../../../AGENTS.md) and the [test plan](../../../docs/TEST_PLAN.md).

Check report freshness and matching app revision, test diff, runtime, VUs and iterations. Reconcile http_reqs and tagged counts with setup and login. Inspect metric thresholds and nested root_group checks. Report failed and skipped operations separately. For latency comparisons, check sample size and route mix. Treat smoke timings as observations and identify any missing evidence for a regression claim.

Read only the required fields. A k6 summary can include sensitive setup data. In the http_req_failed Rate, passes counts true failure samples. Check that against status counts before interpreting the rate. Never reconstruct failed requests by dividing failed checks without verifying the scenario.

Return a table with metric, phase, observed value, expected value or range and source. Mark missing measurements unknown. Preserve the runner verdict. For example, the [spike](../../../docs/reports/stress-and-spike.md) has 480 peak reads within 862 total requests. Each rejected read failed two checks. For a regression decision use the [baseline workflow](../performance-regression-review/SKILL.md).
