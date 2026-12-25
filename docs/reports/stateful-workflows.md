# Stage 9 — Stateful workflows

## What changed with history size?

With one user and immediate JSON writes, the median transfer took about
ten times as long at 5000 initial entries as at 10. Median time awaiting
financial persistence rose from about 2 to 23 ms. Both passes showed
the increase. A page of ten entries stayed near 2250 characters while
its latency grew. The service reads the account and sorts transactions
before slicing the page. Timing these steps individually remains open.

## Volume experiment

On 2026-12-25, tests a301f9e plus local Stage 9.5–9.7 changes ran on fresh
Rolnopol 1.128.0 (224c68d) instances. Node 26.14.0, k6 2.4.0, Docker Engine
29.10.2, Compose 5.8.1, Linux containers on Windows, 12 shared CPUs,
16,700,407,808 bytes shared memory, no per-service limits. Internal network,
default API limits and balance integrity calculation, JSON write debounce
zero, ledger probe, Prometheus 3.5.1, Grafana 12.3.1, nginx 1.28.2 and
two-second telemetry targets.

Run [PERF-010](../TEST_PLAN.md#history-volume) in ascending order, then
descending order. Each run began with 30 ROL and a synthetic history.
One VU repeated an account read, a ten-entry page and a 1 ROL transfer
30 times, pausing 400 ms between iterations. Initial history grew by 30.
All eight runs passed 1616 checks across 792 requests and 240 transfers.
Prometheus counters matched k6. Excluded an earlier ten-entry calibration
before correcting the response length metric names.

HTTP columns show p50/p95 in ms. Persist is the median cumulative
financial persistence time per transfer in ms. Memory shows sampled
app and k6 peaks in decimal MB. Run directories use
`results/monitor/volume-<entries>-immediate-<suffix>`.

| Entries |        Suffix |     Account |        Page |    Transfer | Persist | App / k6 MB |
| ------: | ------------: | ----------: | ----------: | ----------: | ------: | ----------: |
|      10 | 1798226113404 |   1.84/2.79 |   3.57/4.08 |   4.15/5.77 |    1.89 |   69.0/17.8 |
|     100 | 1798226137397 |   2.20/3.09 |   3.39/4.61 |   4.91/9.00 |    2.28 |   91.3/17.9 |
|    1000 | 1798226162421 |   4.02/5.61 |   4.24/6.75 | 12.66/19.46 |    6.63 |   93.3/20.2 |
|    5000 | 1798226189953 | 12.37/18.45 | 12.20/15.00 | 44.50/53.69 |   23.22 |  128.9/26.5 |
|    5000 | 1798226235273 | 13.17/18.23 | 12.76/18.98 | 43.36/56.56 |   23.19 |  170.9/27.9 |
|    1000 | 1798226263414 |   4.09/6.72 |   3.86/6.95 | 13.37/18.14 |    6.65 |   95.4/20.4 |
|     100 | 1798226287809 |   2.04/2.97 |   3.57/9.47 |   4.63/5.96 |    2.15 |   72.3/17.7 |
|      10 | 1798226311162 |   1.94/4.62 |   3.53/4.44 |   4.37/9.28 |    2.03 |   73.3/18.6 |

The full account includes transactions. Its median string length rose
from 5138.5 to 924800.5 UTF-16 code units. The page grew from 2251 to 2273. Server processing, serialization and response transfer all contribute
to HTTP latency. Two short passes provide limited tail and memory evidence.
History composition, the growing file and the account size vary together.

## Concurrency and monitoring

The [write scaling experiment](write-scaling.md) showed that independent
buyers and senders shared a ledger queue. With default persistence, median
wait grew from about 3 to 11 seconds at two and four VUs. The shared-offer
case confirmed a single sale, correct balances and sole ownership during
overlapping requests. See [Stage 9.3](../ROADMAP.md#stage-93--field-purchases-and-transfer-delay-comparison).

The [local dashboard](http://127.0.0.1:3001/d/rolnopol-writes/writes)
shows windowed HTTP percentiles, successful writes, rolling throughput,
HTTP counts, users and resource usage. All 12 panel queries returned data
for archived purchase, transfer and volume runs. Use k6 JSON for final
percentiles and writes.json for the queue and persistence samples.
