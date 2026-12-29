---
name: performance-report-generator
description: Draft an English Rolnopol experiment report or portfolio case study from existing verified measurements.
---

# Write an evidence-based performance report

Use the [test plan](../../../docs/TEST_PLAN.md) and the [spike report](../../../docs/reports/stress-and-spike.md) as a structure guide. Follow [project instructions](../../../AGENTS.md). For a requested repository report use docs/reports. Keep exploratory drafts local.

- Open with the engineering question, decision and strongest observation. Include run IDs, date if known, app and test revisions, local changes, runtime, environment, load model and controls. Identify synthetic data and missing fields.
- Reconcile denominators, units and source fields before rounding. Distinguish whole runs from phase windows, scheduled work from completed work, HTTP errors from failed checks, and repetition from independent evidence.
- Link claims to a committed source or a reproducible extraction step. Keep local-only artifact paths in code spans. Exclude secrets, payloads, machine-specific paths and raw logs.
- Explain alternative interpretations, rejected attempts, limitations and the next decision. If reporting AI evaluation, distinguish correct decisions, abstentions, consistency and time spent by reviewers.

Verify local links and formatting. Keep publication separate from drafting. Do not trigger inference, deployment or new load to fill gaps in a report.
