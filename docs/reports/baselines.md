# Stage 12 — Full C repeatability and threshold review

The profile p95 was more stable than the offers p95 across five runs of
the same build. The slowest offers p95 was 10.55 ms, about 50% above the
median. Both latency checks remain advisory after validation.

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

## Local validation

On 2026-12-27 three sequential runs in a fresh checkout of 7efcfc8 used
the application, schedule and local environment above. The Dockerfile
line endings were matched to the original working copy before collection.
All workload and analysis fingerprints and ordered layers matched. The
[rule](baseline-rule.json) was frozen during warm-up before the first
business sample. The reviewed 1 ms minimum screens out sub-millisecond
changes. Warn only above the median plus the larger of 1 ms and three
unscaled MADs. The exact limits are 7.232815 ms and 8.181389 ms.

| Run suffix    | Profile p95 ms | Offers p95 ms | Warnings |
| ------------- | -------------: | ------------: | -------: |
| 1798395050233 |          5.261 |         2.662 |        0 |
| 1798395447739 |          5.346 |         4.287 |        0 |
| 1798395845313 |          5.403 |         2.424 |        0 |

The [comparison output](baseline-validation.json) records zero warnings
in three runs for each stream. All 2,010 requests and 4,044 checks passed.
Seven polls failed, including four incomplete byte readings. Maximum
observed telemetry age was 4.762 s. All runs retained eight series.
Offers p95 fell 39–65% below the reference median on unchanged code.
The cause of this session difference remains open. All six observations
were below their reference medians. Keep the rule advisory given the
small sample and limited coverage near the upper limits. Only synthetic
shifts tested detection of a slowdown.

## Hosted pilot

On 2026-12-27 [attempt 1](https://github.com/DominiKrzywon/rolnopol-performance-tests/actions/runs/52147529476/job/161250577104)
passed the write probe and archive verifier for
`soak-mixed-full-c-default-1798393736723`. Tests 756dc78 used Rolnopol
1.128.0 (224c68d), the same full C schedule and service limits as above,
Ubuntu 24.04, four Docker CPUs, 16,464,277,504 bytes of Docker memory,
Node 26.13.1, Compose 2.38.2 and k6 2.4.0.

The verifier accepted 670 requests, 610 iterations, 1,348 passing checks
and eight resource series. Profile p95 was 2.069 ms and offers p95 was
2.570 ms. One poll failed, with zero incomplete byte readings and a maximum
telemetry age of 3,119 ms. Sampled CPU peaked at 9.35% for Rolnopol and
1.64% for k6. Peak memory was 69.71 MB and 32.12 MB respectively.
Cleanup removed the workload and monitoring resources. GitHub uploaded
seven files in [the artifact](https://github.com/DominiKrzywon/rolnopol-performance-tests/actions/runs/52147529476/artifacts/17991502797).
The downloaded ZIP matched GitHub's SHA-256 and passed offline archive
verification. The runner used an Intel Xeon 6975P-C and Docker 28.0.4.
The test revision and environment differed from the local reference,
including three application layers. The comparator returned incomparable.
One observation cannot estimate hosted dispersion.

## Threshold decision

Keep the local full C warnings at 7.232815 ms for profile and 8.181389 ms
for offers. All six holdout p95 values were below the reference medians.
The three runs therefore exercised the faster side of the distribution.
The slowest unchanged reference exceeded the offers limit by 2.371 ms.
This in-sample observation illustrates why a single warning deserves a
repeat measurement. The independent validation count remains 0 of 3.

CI checks the saved policy, calculations and counts. Keep both latency
limits out of merge criteria. Before changing that decision, collect
independent measurements across days and verify sensitivity to a known
application change. Keep the GitHub pilot exploratory until compatible
repeats establish its own spread.

The [failed mount probe](https://github.com/DominiKrzywon/rolnopol-performance-tests/actions/runs/52146914801/job/161248604054)
preceded report creation. The original upload found no files. The artifact
API returned 404 during review. A subsequent successful archive verified
offline. The updated workflow writes step outcomes even after a failed
probe. Verification of that failure upload on GitHub remains pending.
