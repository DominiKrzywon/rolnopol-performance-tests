# Stage 9.4 — Write scaling

## What changed as buyers increased?

With the default write delay, doubling the number of active buyers from
two to four increased median ledger wait from 3.04 to 11.11 seconds.
The operation held the ledger for about 4.04 seconds in both runs.
Throughput stayed near 0.248 sales/s. Independent offers still share the
same financial queue. The four financial persistence calls inside each
sale accounted for about 4.01 seconds.

## Conditions

Local runs on 2026-12-25 used Rolnopol 1.128.0 (224c68d), tests 07a0683
with local Stage 9.3 and 9.4 changes, Node 26.14.0, k6 2.4.0, Docker Engine
29.10.2 and Compose 5.8.1. Linux containers on Windows shared 12 CPUs and
16,700,407,808 bytes of memory without individual service limits. Each
run recreated the app on the internal network with default rate limits.
Prometheus 3.5.1, Grafana 12.3.1 and nginx 1.28.2 ran locally with
two-second telemetry targets. Tests ran sequentially.

Each VU used an independent pair for ten transfers of 1 ROL or five
unique offers of 25 ROL. A one-second pause separated successive writes.
Default financial persistence uses a 1000 ms debounce. Immediate sets
the delay to zero for all JSON files. Both variants retain the ledger lock
and use the same [timing probe](../../infrastructure/ledger-probe.mjs).
See the [workload and measurement method](../TEST_PLAN.md#monitored-write-scaling).

## Measurements

Small used two VUs and concurrent used four. Times are milliseconds.
Wait, hold and persistence columns are medians. One monitored run per
combination completed 180 transactions in total across 576 HTTP requests.
All 1248 checks and every threshold passed. Prometheus counts matched k6.

| Workload                      | Sales or transfers | HTTP p50 | HTTP p95 |     Wait |    Hold | Persistence |    TPS |
| ----------------------------- | -----------------: | -------: | -------: | -------: | ------: | ----------: | -----: |
| purchase concurrent default   |                 20 | 15157.23 | 15214.17 | 11114.80 | 4039.63 |     4007.18 | 0.2475 |
| purchase concurrent immediate |                 20 |     9.49 |    14.95 |     2.95 |    4.03 |        1.90 | 4.9213 |
| purchase small default        |                 10 |  7080.93 |  7630.82 |  3036.97 | 4038.95 |     4006.18 | 0.2475 |
| purchase small immediate      |                 10 |     7.59 |    11.42 |     0.44 |    4.45 |        2.74 | 2.4716 |
| transfer concurrent default   |                 40 | 15030.32 | 15038.11 | 11020.18 | 4007.74 |     4006.76 | 0.2495 |
| transfer concurrent immediate |                 40 |     7.28 |    21.92 |     1.48 |    3.35 |        2.64 | 4.3913 |
| transfer small default        |                 20 |  7015.49 |  7071.99 |  3004.49 | 4007.29 |     4006.44 | 0.2495 |
| transfer small immediate      |                 20 |     7.83 |    12.33 |     0.61 |    3.59 |        2.76 | 2.1993 |

Sampled peaks use CPU percent of one core / decimal MB. Each run ID
identifies its directory under `results/monitor/` and Prometheus testid.

| Run ID                                      | App CPU / MB | k6 CPU / MB |
| ------------------------------------------- | -----------: | ----------: |
| purchase-concurrent-default-1798223333209   |   14.84/61.3 |   1.46/22.5 |
| purchase-concurrent-immediate-1798223295804 |   24.07/70.3 |   0.89/18.4 |
| purchase-small-default-1798223087116        |   15.18/62.1 |   1.25/19.3 |
| purchase-small-immediate-1798223278421      |   12.66/60.6 |   1.74/16.6 |
| transfer-concurrent-default-1798223470819   |   14.28/70.5 |   1.76/22.4 |
| transfer-concurrent-immediate-1798223312221 |   14.78/71.2 |   9.36/19.1 |
| transfer-small-default-1798223162388        |   14.89/66.2 |   1.24/19.8 |
| transfer-small-immediate-1798223065700      |   11.83/62.8 |   0.91/17.6 |

## Interpretation limits

The probe measures the time awaiting persistence, including scheduled
delay. Lock hold includes that time. The HTTP and probe medians describe
different distributions. The probe adds unquantified overhead. Short
immediate runs include the first burst and fewer pauses than iterations.
Their TPS largely reflects pacing. Maximum throughput remains open.
Docker observations can miss short peaks. Some final stats polls returned
EOF as k6 exited. The runner checks all eight series and queries CPU and
memory inside the transaction window.
