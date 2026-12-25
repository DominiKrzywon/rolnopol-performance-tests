# Rolnopol stress, spike and recovery

## What limited successful reads?

At eight VUs the standard spike completed 200 of 480 reads successfully.
Repeating the same profile with the API limit raised to 300 per 30 seconds
completed all 480. That is a 2.4-fold increase in accepted throughput at the
same attempted rate. The default per-IP limit constrained this journey.
Eight reads per second is an observed operating point. Maximum backend
capacity remains unknown.

## Conditions and evidence

Local runs on 2026-12-25 used Rolnopol 1.128.0 (224c68d), performance
tests bdadd71 with local Stage 8 changes, Node 26.14.0, k6 2.4.0, Docker
Engine 29.10.2, Compose 5.8.1 and Linux containers on Windows. The engine
shared 12 CPUs and 16,700,420,096 bytes of memory without per-service
limits. Each run used a fresh app on an internal network and a single k6
generator. Monitoring used Prometheus 3.5.1, Grafana 12.3.1 and nginx
1.28.2, with two-second sampling targets. No cloud export was enabled.

See the [three two-VU reference runs](../ROADMAP.md#stage-81--local-reference),
[workload schedules](../../tests/stress/schedule.ts) and
[measurement rules](../TEST_PLAN.md#bounded-stress-and-spike).
Each pressure run registered eight accounts and logged in once per VU.
Each iteration read profile, offers and financial account in sequence
before a three-second pause. Each local run directory under
`results/monitor/<testid>/` contains the k6 summary, HTML, raw samples
and phase analysis. Raw samples are excluded from Git.

Two preliminary ramps are excluded. In stress-1798196770193 the explicit
JSON output replaced the Prometheus output. The runner now names both
outputs on the command line. In stress-1798197891823 the elapsed clock
jumped from 7m34s to 48m10s during recovery. The watchdog stopped the
generator after 602 completed iterations and two interruptions. Cleanup
ran in both cases.

## Gradual ramp

Stress-1798200832033 completed 648 iterations with zero interruptions.
Prometheus and k6 agreed on 1,960 requests. Eight Docker series were present.
The first HTTP 429 came at 175.83 seconds, during the four-VU hold.
The table excludes 15-second transitions and authentication.

| Hold           | Seconds | Attempts | HTTP 200 | HTTP 429 | Accepted/s | HTTP 200 p95 (ms) |
| -------------- | ------: | -------: | -------: | -------: | ---------: | ----------------: |
| 2 VUs          |      60 |      120 |      120 |        0 |       2.00 |              8.10 |
| 3 VUs          |      60 |      180 |      180 |        0 |       3.00 |              9.67 |
| 4 VUs          |      60 |      240 |      206 |       34 |       3.43 |              5.91 |
| 6 VUs          |      60 |      360 |      218 |      142 |       3.63 |              5.95 |
| 8 VUs          |      60 |      480 |      200 |      280 |       3.33 |              5.89 |
| 2 VUs recovery |     120 |      240 |      240 |        0 |       2.00 |              7.54 |

Across all phases 554 reads returned HTTP 429, including 98 during
transitions. These account for all 1,108 failed checks. There were no
5xx responses. Limiter windows can straddle phase boundaries, which
explains why a hold can accept more than 200 reads in a minute.
The first qualifying recovery window started at +3 s and was confirmed
at +33 s. During the eight-VU hold the sampled CPU maxima were 13.29%
of one core for Rolnopol and 6.79% for k6. Peak memory was 61.64 MiB
and 30.93 MiB respectively.

## Spike comparison

Both spikes held two VUs for 60 seconds, rose to eight in one second,
held for 60 seconds, returned to two in one second and continued for
120 seconds. Each completed 282 iterations without interruption and
862 HTTP requests including authentication. All eight Docker series
were present and Prometheus counts agreed with k6.

| Metric                                    | spike-1798197334735 | capacity-1798197613354 |
| ----------------------------------------- | ------------------: | ---------------------: |
| API limit per IP per 30 s                 |                 100 |                    300 |
| Peak attempts per second                  |                8.00 |                   8.00 |
| Peak accepted reads per second            |                3.33 |                   8.00 |
| Peak HTTP 429                             |                 280 |                      0 |
| HTTP 5xx across run                       |                   0 |                      0 |
| Failed checks across run                  |                 560 |                      0 |
| Baseline HTTP 200 p95 (ms)                |                5.93 |                   7.84 |
| Peak HTTP 200 p95 (ms)                    |               10.37 |                   8.19 |
| Peak HTTP 429 p95 (ms)                    |                5.40 |                    n/a |
| Recovery phase HTTP 200 p95 (ms)          |                7.84 |                   7.64 |
| First qualifying window (s after descent) |                  12 |                      0 |
| Peak phase app CPU (% of one core)        |               14.60 |                  15.65 |
| Peak phase k6 CPU (% of one core)         |                7.07 |                   7.63 |
| Peak phase app memory (MiB)               |               55.41 |                  52.41 |
| Peak phase k6 memory (MiB)                |               24.88 |                  26.04 |

The standard spike's first rejection arrived 73.27 seconds after scenario
start, 12.27 seconds into the peak. The last arrived at 119.24 seconds.
Both checks failed on each rejected read. All 240 recovery reads succeeded.
The first qualifying window started at +12 s and was confirmed at +42 s.
The full recovery p95 still exceeded 120% of baseline. A qualifying window
does not guarantee sustained latency stability over the remaining run.
In the raised-limit variant the first window qualified at +0 s and was
confirmed at +30 s.

## Interpretation limits

The CPU and memory figures are sampled maxima during the 60-second
peak, using Docker series over that interval. Neither service showed
evidence of resource exhaustion in those samples. Short bursts can fall
between observations. Docker statistics omit the host-side monitoring
process. A single paired comparison with different starting latencies
cannot establish a latency improvement or a regression threshold.
The generator is closed-loop, so longer responses can reduce offered load.
All VUs shared one source IP. Different client distributions can produce
different rejection rates. Keep the default limiter for normal tests.
