# Stage 12 — Baselines and regressions

Implementation plan for [roadmap Stage 12](ROADMAP.md#next-stages).
No latency budget has been approved. The first question is how often an
unchanged application would trigger a warning on each runner.

## 12.1 — Freeze one reference workload

Reuse [soak calibration](RUNNING.md#soak-calibration) on a fresh dedicated
instance with local monitoring and cloud export off. Start monitoring once
per session with `npm run monitoring:up`. Run `npm run test:soak -- full-c`
sequentially. Keep the existing warm-up, guards, teardown, default data,
ledger probe and verified limits of 2 CPUs and 512 MiB per service.

The [calibration report](reports/soak-calibration.md) provides the expected
shape for this revision. Verify it against the current schedule before
collecting a series. In 300 seconds, ten VUs schedule 600 business requests
at two per second. Expect 70 support requests, 610 iterations and 1,348
passing checks. Reconcile each stream with the workload constants.

| Stream                         | Expected successes | Use                                                |
| ------------------------------ | -----------------: | -------------------------------------------------- |
| PERF-003 profile               |                300 | Primary p95                                        |
| PERF-004 offers                |                120 | Secondary p95, track offer count and response size |
| Account and history            |          90 and 48 | Diagnostic only                                    |
| Profile reads replacing writes |          30 and 12 | Keep separate from PERF-003                        |

Use the HTTP 200 business samples in [mix.json](../infrastructure/mixed.mjs)
with the existing interpolation and window rules. Retain p50, p99, counts
and sparse-tail flags for diagnosis. Exclude setup, login and teardown.
The [mixed experiments](reports/mixed-workload.md) show that the direction
of differences can change between rounds. The one-minute arrival journey
only schedules about 40 reads per endpoint. Full C gives more samples
without business writes. It cannot establish a budget for transfers,
purchases, longer soaks or other data volumes.

## 12.2 — Make each run auditable

Add a versioned manifest writer in `infrastructure/baseline.mjs`. Integrate
with [monitor.mjs](../infrastructure/monitor.mjs) for collection and
[smoke.mjs](../infrastructure/smoke.mjs) for the final cleanup outcome.
Keep the k6 journey unchanged. Store the manifest beside the summary,
`mix.json`, raw samples and any stop evidence in the unique run directory.

- Record schema version, run ID, timestamps, session and order, app version
  and full SHA, test SHA and dirty state, workload and analysis fingerprints.
- Capture runner class, host OS, CPU model and available resources, actual
  container limits, Node, k6, Docker and Compose versions, monitoring mode,
  scrape interval, data configuration, schedule, VUs and image identities.
  Use an allowlist and exclude credentials, headers and raw bodies.
- Verify fresh matching artifacts, counts, checks, thresholds, resource
  telemetry, guard status and cleanup. Any failure, drop, interruption or
  late completion blocks latency comparison. Preserve failures in the report.
- Require clean pinned revisions for published references. Within a reference
  series match all controlled inputs. For a candidate allow only a declared
  app revision change with the same test and environment. Record incidental
  differences such as timestamps. Split different runner classes or hardware
  into cohorts. Reject missing fields, duplicate IDs and stale evidence.

The [runner](../infrastructure/smoke.mjs) now captures one manifest per
monitored full C run. [Reference validation](../infrastructure/baseline.mjs)
reconciles the workload with the raw samples and checks cleanup. Use the
[offline verifier](../infrastructure/verify-baseline.mjs) to check one
archive or enforce matching controlled inputs across a reference series.
See the [commands](RUNNING.md#full-c-reference-evidence) and
[negative tests](../infrastructure/baseline.test.mjs).

### Local pilot

On 2026-12-27 run `soak-mixed-full-c-default-1798389877660` used Rolnopol
1.128.0 (224c68d) and tests 5afef3f with local Stage 12 changes. Windows
10.0.19045, i5-10400F, Docker Desktop Linux containers with 12 shared CPUs
and 16,700,420,096 bytes, Engine 29.10.2, Compose 5.8.1, Node 26.14.0,
k6 2.4.0, Prometheus 3.5.1 and Grafana 12.3.1. The full C settings above
used local two-second monitoring. Both container limits were verified.

All 670 requests, 610 iterations and 1,348 checks reconciled. No failed
thresholds, HTTP failures, dropped starts, interrupted iterations or late
business completions occurred. Profile p95 was 6.10 ms and offers p95
was 7.85 ms. Eight resource series were present. One poll failed, with
zero byte parsing failures and a maximum observed telemetry age of 2,995 ms.
Cleanup left no dedicated container or network. The monitoring stack stayed up.

This dirty pilot ran alongside development work. The initial digest used
absolute paths. The final portable digest and stricter validation were
replayed successfully on a disposable copy. The earlier user run
`soak-mixed-full-c-default-1798388780501` passed the workload and raw
sample checks but lacks a manifest. Exclude both from reference estimates.

## 12.3 — Measure repeatability

The [local series](reports/baselines.md) is complete. Use the
[offline analysis](RUNNING.md#full-c-repeatability) to reproduce it.
The [manual workflow](../.github/workflows/baseline.yml) passed local
actionlint and the [first successful hosted pilot](reports/baselines.md#hosted-pilot).
The three validation runs are documented in 12.4.

Start with five valid unchanged local runs across two sessions, then reserve
three fresh unchanged runs for validation. Freeze the proposed rule before
opening the validation results. Budget 40 minutes of scheduled traffic per
runner class plus startup, monitoring and cleanup. Record every attempt.
Pause on a safety stop or unexplained failure. Never discard a slow valid run.

Add a bounded manual GitHub Actions workflow for one full C run per dispatch.
Reuse checkout and artifact conventions from [k6.yml](../.github/workflows/k6.yml).
Use read-only repository access, a fixed timeout, isolated Compose, local
monitoring, cleanup and evidence upload even on failure. No custom targets,
cloud export or Pages publication. Verify one pilot including write access,
resource headroom and teardown. Then repeat the same design on fresh hosted
workers. Count a qualifying pilot only if the protocol remains unchanged.

For each cohort report individual run p95 values, median, min, max and
median absolute deviation (MAD) in milliseconds. Report relative MAD when
the median is positive. Compare dispersion and validation warnings across
cohorts. Record session order, CPU, memory and offered load alongside outliers.
An isolated local container may still share its host. Document contention
and avoid attributing differences to hosting alone. Insufficient matching
workers leave the hosted result exploratory.

## 12.4 — Test the comparison rule

The [offline comparator](../infrastructure/compare-baseline.mjs) evaluated
[three independent holdouts](reports/baselines.md#local-validation).
The approved minimum is 1 ms per stream. Use the
[comparison command](RUNNING.md#offline-latency-comparison).
Keep one observation per run and stream. Never average window percentiles.
Store the frozen reference IDs, per-run values, cohort key, method version
and reviewed parameters in a small versioned JSON file under `docs/reports/`.

1. Validate compatibility and run health first. Report invalid runs and
   incompatible comparisons separately. Neither counts as a pass.
2. Report candidate p95 minus reference median in ms and percent using
   unrounded values. Omit the percentage for a zero denominator.
3. Trial a warning when the increase exceeds both three MADs and a
   reviewed minimum meaningful increase in ms for that stream. Choose the
   minimum before validation using measurement resolution and the smallest
   slowdown worth investigating. Without agreement report deltas only.
   Three MADs is a pilot heuristic with no guaranteed false alarm rate.
4. Replay the three held-out runs and report warnings per stream and per
   run. Test equality, zero MAD, one outlier, missing samples and a known
   above-limit shift using synthetic fixtures. A synthetic shift verifies
   the comparator only. Preserve original evidence.
5. Investigate a warning with fresh reference and candidate runs in both
   orders. Require repeated increases and review resource and data changes
   before attributing a slowdown to the application. If no second app
   revision is available, document that real regression detection is untested.

## 12.5 — Review and close

Local review complete. The [decision](reports/baselines.md#threshold-decision)
keeps latency advisory. CI verifies the calculations and report consistency.
Hosted failure evidence and repeated measurements remain follow-ups.

Keep smoke and PR checks focused on correctness. Recommend advisory use,
more measurement or a scoped budget per runner and stream. A warning on
unchanged validation runs triggers investigation and fresh validation after
any tuning. Even zero warnings in three runs gives limited evidence.
Never silently replace a reference with the latest successful run.

Run `npm run typecheck`, `npm run lint`, `npm run format:check` and
`node --test infrastructure/*.test.mjs`. Verify manual workflow success
and failure artifacts. Publish a reviewed English report in
`docs/reports/baselines.md` with run IDs, revisions, configuration,
exclusions, variability, validation results and threshold decisions.
Update [running instructions](RUNNING.md), [test plan](TEST_PLAN.md),
[decisions](DECISION_LOG.md) and the roadmap checkpoint. Keep unresolved
hosted verification explicit. Reserve portfolio presentation for Stage 13.
