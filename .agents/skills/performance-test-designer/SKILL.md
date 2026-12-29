---
name: performance-test-designer
description: Design a Rolnopol k6 experiment, identify coverage gaps and predict request counts before writing or changing a scenario.
---

# Design a performance experiment

Start with the [case catalog](../../../docs/TEST_CASES.md), [plan](../../../docs/TEST_PLAN.md) and [decisions](../../../docs/DECISION_LOG.md). Identify the closest PERF case and the question it leaves open. Reuse an existing case when only a parameter changes.

- Define a falsifiable hypothesis, a control, the single intended change and what would disprove it. State persistence, initial data, rate limit, resource budget and teardown.
- Sketch the user journey. Distinguish setup, first use of each role per VU, iteration calls and recovery reads. Include a worked count or a rate estimate with assumptions. For open arrivals separate scheduled starts, dropped starts, completions and drain time.
- Specify business checks, operation tags, success criteria and stop conditions. Separate expected contention from failures. PERF-009 requires one sale across two buyers and final ownership and balance checks. PERF-008 uses independent offers.
- Return the proposed design in Polish with known gaps and measurement limits. For implementation use the [k6 conventions](../rolnopol-k6/SKILL.md). A design request alone does not start load.
