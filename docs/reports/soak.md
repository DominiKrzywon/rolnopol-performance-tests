# Stage 11.2–11.3 — Mixed workload

On 2026-12-27 the local runs used tests 6e294f2 and Rolnopol 1.128.0
(224c68d). The [calibration environment](soak-calibration.md) provides
the runtime versions and settings. Windows hosted Linux containers with
12 shared CPUs and 16,700,420,096 bytes. App and k6 each had 2 CPUs and
512 MiB. Fresh instances ran sequentially at two operations per second
with ten preallocated VUs, default persistence and API limits.

| Run ID                                 | HTTP | Iterations | Checks passed | Ledger writes |
| -------------------------------------- | ---: | ---------: | ------------: | ------------: |
| soak-mixed-10m-c-default-1798364928420 | 1294 |       1210 |          2596 |             0 |
| soak-mixed-10m-b-default-1798365624570 | 1294 |       1210 |          2596 |            84 |
| soak-mixed-30m-c-default-1798366613268 | 3790 |       3610 |          7588 |             0 |
| soak-mixed-30m-b-default-1798368573509 | 3790 |       3610 |          7588 |           252 |

All thresholds passed with zero HTTP failures, dropped starts or late
completions. Peak estimated API starts per 30 s were 62 and 66 for the
short and long pairs. Each 30-minute run had 900 memory observations
per service with maximum gaps of 2.01 s. The B console showed a Docker
stats EOF at shutdown and an incomplete error message. The recorded
series covered the scheduled workload.

## Five-minute windows

Memory medians in MiB from Prometheus. HTTP 200 latency in ms from
mix.json. Each window contains 300 profile reads, 120 offer reads,
90 account reads and 48 histories. B also completed 30 transfers and
12 purchases per window. Treat sparse p99 estimates as descriptive.

| Minutes | C app | B app | C k6 | B k6 | B profile p95 | B profile p99 | B transfer p95 |
| ------- | ----: | ----: | ---: | ---: | ------------: | ------------: | -------------: |
| 0–5     |  51.5 |  53.0 | 29.0 | 28.6 |          5.46 |          6.22 |        6046.96 |
| 5–10    |  54.6 |  56.6 | 36.8 | 36.2 |          5.34 |          5.72 |        6047.87 |
| 10–15   |  56.6 |  57.3 | 44.5 | 44.7 |          5.71 |          6.49 |        6048.70 |
| 15–20   |  56.8 |  58.0 | 50.2 | 49.1 |          5.58 |          6.39 |        6053.32 |
| 20–25   |  56.9 |  59.3 | 59.4 | 60.3 |          5.60 |          6.62 |        6049.61 |
| 25–30   |  57.5 |  60.0 | 65.3 | 66.1 |          5.47 |          6.21 |        6054.66 |

The generator grew similarly in both variants. B app memory rose by
7 MiB across window medians. B offers fell from 94 to 22 while C held
94, changing response size. B median ledger hold was 4009.04 ms.
One pair leaves the cause of memory growth unresolved. The B/C repeat is deferred.
