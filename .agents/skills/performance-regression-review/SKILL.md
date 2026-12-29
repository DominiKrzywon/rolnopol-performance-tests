---
name: performance-regression-review
description: Assess a Rolnopol latency regression claim or baseline warning using Stage 12 comparability and dispersion rules.
---

# Review a regression claim

Read the [decision log](../../../docs/DECISION_LOG.md), [baseline report](../../../docs/reports/baselines.md) and [comparator](../../../infrastructure/compare-baseline.mjs). Prefer saved comparison output or an offline replay with verified inputs.

1. Check provenance, workload, offer count, persistence, limits, monitoring and independent run identity. Apply the project's platform and ordered filesystem rules. List differing fields and stop the regression verdict on invalid or incomparable evidence.
2. For each endpoint report the full-window HTTP 200 sample count, p95, reference median, unscaled MAD and delta in ms. A zero median makes the percentage undefined. Keep slow valid runs. Never pool percentiles across runs.
3. Use the approved minimum and strict greater-than rule for matching full C evidence. Report equality as within the limit. Separate a single advisory warning from a reproducible change. Use independent holdouts and identify the next controlled repeat.

Return the comparator status, supporting evidence and uncertainty. Preserve CI gates. Do not silently recalibrate thresholds or use a hosted pilot as a local reference.
