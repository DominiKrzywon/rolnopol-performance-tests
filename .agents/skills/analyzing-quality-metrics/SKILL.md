---
name: analyzing-quality-metrics
description: Interpret k6 JSON summaries, failures and differences between Rolnopol runs.
---

# analyzing quality metrics

Follow [project guidance](../../../AGENTS.md) and the [test plan](../../../docs/TEST_PLAN.md).

Check report freshness and matching app revision, test diff, runtime, VUs and iterations. Reconcile http_reqs and tagged counts with setup and login. Inspect metric thresholds and nested root_group checks. Report failed and skipped operations separately. For latency comparisons, check sample size and route mix. Treat smoke timings as observations and identify any missing evidence for a regression claim.
