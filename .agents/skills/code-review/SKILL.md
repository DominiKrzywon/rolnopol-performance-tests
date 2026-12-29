---
name: code-review
description: Review one k6 exercise or a focused scenario diff in Rolnopol.
---

# Review a k6 scenario

Follow [project guidance](../../../AGENTS.md) and the [test plan](../../../docs/TEST_PLAN.md).

Trace the changed request from the test to its domain function and operation threshold. Check status and business fields, missing data, zero values and failure paths. Report findings by impact with file locations, a concrete failing example and a minimal hint. Distinguish observed failures from untested risks. Preserve the learner's implementation during review.

Check the [PERF contract](../../../docs/TEST_CASES.md) and [coding standards](../../../docs/CODING_STANDARDS.md). Trace what executes after a failed check, including dependent writes. A VU switching from sender to buyer needs distinct role sessions. Match every operation tag to its threshold and confirm whether the count is deterministic. Review 404 handling in PERF-009 against its two-buyer exception before flagging a failure.

Use the PERF ID and file line for each finding. If no defect is supported, identify any unverified paths without inventing findings. A review alone does not run load or edit the scenario.
