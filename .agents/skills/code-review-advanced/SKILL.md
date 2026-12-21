---
name: code-review-advanced
description: Review cross-cutting changes to k6 sessions, Compose, reports or multiple journeys.
---

# code review advanced

Follow [project guidance](../../../AGENTS.md) and the [test plan](../../../docs/TEST_PLAN.md).

Map affected entry points and mounted paths. Follow setup data into each VU, login failure guards, repeated requests and cleanup. Check isolation, tag cardinality, leaked credentials and propagation of failed thresholds to process exit. Compare relevant runs using the same snapshot and workload. Report the first divergent step with reproduction evidence.
