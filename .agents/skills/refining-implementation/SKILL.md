---
name: refining-implementation
description: Simplify an existing k6 scenario while preserving its measured behavior.
---

# refining implementation

Follow [project guidance](../../../AGENTS.md) and the [test plan](../../../docs/TEST_PLAN.md).

Start with one journey. Keep expectations beside requests, move repeated transport details into domain functions and preserve tag names. Compare VU state, pauses, request ordering and expected counts before and after the edit. Validate the relevant entry points and explain any intentional difference in check totals.
