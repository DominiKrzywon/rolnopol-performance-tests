# Stage 12.3 — Local full C repeatability

The profile p95 was more stable than the offers p95 across five runs of
the same build. The slowest offers p95 was 10.55 ms, about 50% above the
median. Keep latency checks advisory until independent validation.

## Measurements

On 2026-12-27 the clean test revision 7efcfc8 exercised fresh dedicated
Rolnopol 1.128.0 instances (224c68d). Full C scheduled 600 business reads
in 300 seconds with ten VUs, the default data snapshot, ledger probe,
internal Compose network and no cloud export. Session one ran three times.
After reviewing the archives and a two-minute pause, session two ran twice
on the same host and monitoring stack. No attempts were excluded.

Windows 10.0.19045, i5-10400F, Docker Desktop Linux containers, 12 shared
CPUs and 16,700,420,096 shared bytes. The app and k6 each had 2 CPUs and
512 MiB. Node 26.14.0, Docker Engine 29.10.2, Compose 5.8.1, k6 2.4.0,
Prometheus 3.5.1 and Grafana 12.3.1 with two-second monitoring.
The [machine-readable series](baseline-full-c.json) includes full revisions,
fingerprints, original IDs, run order, artifact digests and resource peaks.
See the [reproduction procedure](../RUNNING.md#full-c-repeatability).

| Session / order | Run suffix    | Profile p95 ms | Offers p95 ms | Peak app CPU % | Peak k6 CPU % |
| --------------- | ------------- | -------------: | ------------: | -------------: | ------------: |
| 01 / 1          | 1798390954170 |          5.873 |         7.069 |          16.93 |          4.47 |
| 01 / 2          | 1798391350511 |          6.409 |         7.023 |          13.88 |          4.43 |
| 01 / 3          | 1798391747282 |          6.046 |        10.552 |          13.67 |          5.35 |
| 02 / 1          | 1798392264201 |          6.351 |         6.636 |          16.85 |          5.13 |
| 02 / 2          | 1798392660127 |          6.233 |         4.919 |          19.26 |          4.51 |

| Operation | Samples per run | Min ms | Median ms | Max ms | MAD ms | Relative MAD |
| --------- | --------------: | -----: | --------: | -----: | -----: | -----------: |
| Profile   |             300 |  5.873 |     6.233 |  6.409 |  0.176 |        2.83% |
| Offers    |             120 |  4.919 |     7.023 | 10.552 |  0.386 |        5.50% |

Each observation is one whole-run HTTP 200 p95. The calculation uses
unrounded values, with the median absolute deviation divided by the median
for relative MAD. An independent interpolation from raw samples reproduced
all ten p95 values and both medians and MADs.

## Evidence and limits

All five runs passed with 3,350 HTTP requests, 3,050 iterations and 6,740
checks in total. No HTTP failures, dropped starts, late business completions
or interrupted iterations occurred. Each run retained eight resource series
and verified cleanup. Nine polls failed, including four incomplete Docker
byte readings. Maximum observed telemetry age was 4.833 s against a 30 s
guard. The sampled peaks can miss short bursts.

The slowest offers run had 12 of 120 responses above 10 ms throughout the
window. The other four runs had one such response combined. This is a
descriptive count. The offer count stayed at 34 and response length at
9,671 characters. Sampled app CPU peaked highest in the fastest offers run.
There is insufficient evidence to attribute the spread to a particular cause.

The initial image index equality check would separate the cached rebuilds.
During collection we recorded Docker image evidence beside the original
manifests. The first layer list was transcribed from the live inspection.
All seven ordered layers and the platform matched across the five runs.
The [comparison rule](../DECISION_LOG.md) preserves the differing image IDs.
Image config digests differed and full runtime configuration equivalence
was not independently established. The two sessions share one machine and
day. Development work on that host may have affected timings.

No hosted run or held-out validation was performed. No thresholds were set.
Freeze the comparison rule before collecting three fresh holdouts.
