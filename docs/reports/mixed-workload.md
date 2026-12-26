# Stage 10.6 — Mixed workload

At two scheduled operations per second, adding 7% financial writes produced
no repeatable increase in read p95 against both controls. Only offers in
round two exceeded both controls. The direction changed across rounds.
The [design](../MIXED_WORKLOAD.md) uses independent readers on fresh accounts.
It does not cover reads of the writer's account or high contention.

## Conditions

On 2026-12-26 tests 76f2a51 with local Stage 10.6 changes ran sequentially
on fresh dedicated Rolnopol 1.128.0 (224c68d) instances. Node 26.14.0, k6
2.4.0, Docker Engine 29.10.2, Compose 5.8.1, Linux containers on Windows,
12 shared CPUs, 16,700,420,096 shared bytes, no service limits, internal
network, default persistence and API limits, ledger probe, local Prometheus
3.5.1 and Grafana 12.3.1 with two-second telemetry targets. No cloud export.

Each run scheduled 300 profiles, 120 offer lists, 90 account reads and
48 histories in 300 s. A used eight VUs and 1.86 business requests/s.
B and C used ten VUs and 2.00/s. B added 30 transfers and 12 sales.
C replaced those slots with separately tagged profile reads. All nine
runs matched the plan with no HTTP failures, dropped starts, interruptions
or late completions. All 11856 checks passed across 5892 HTTP requests.
Prometheus totals matched k6 and each run produced eight resource series.
Peak estimated API starts per 30 s were 57 in A and 62 in B and C.

## HTTP 200 p95 by round (ms)

Differences use unrounded values. Read each row within its own round.

| Round | Stream  |     A |     B |     C | B minus A | B minus C |
| ----- | ------- | ----: | ----: | ----: | --------: | --------: |
| 1     | profile |  6.56 |  6.39 |  5.93 |     -0.17 |      0.46 |
| 1     | offers  |  9.38 |  6.50 | 10.55 |     -2.88 |     -4.05 |
| 1     | account |  5.69 |  5.49 |  5.47 |     -0.20 |      0.02 |
| 1     | history |  6.14 |  5.40 |  6.89 |     -0.75 |     -1.49 |
| 2     | profile |  6.01 |  5.72 |  7.33 |     -0.29 |     -1.62 |
| 2     | offers  | 10.09 | 10.33 |  6.75 |      0.25 |      3.58 |
| 2     | account |  5.27 |  5.78 |  5.88 |      0.51 |     -0.09 |
| 2     | history |  8.50 |  5.51 |  6.81 |     -3.00 |     -1.30 |
| 3     | profile |  7.17 |  5.92 |  7.76 |     -1.25 |     -1.84 |
| 3     | offers  |  7.11 |  6.84 |  6.60 |     -0.27 |      0.24 |
| 3     | account |  5.30 |  5.66 |  5.77 |      0.37 |     -0.11 |
| 3     | history |  8.90 |  5.96 |  9.56 |     -2.95 |     -3.61 |

In each B run, 288 of 558 base reads fell entirely within client write
intervals estimated from completion timestamps and durations. Repeated
timing reflects the fixed schedule. Median ledger hold ranged from 4009
to 4012 ms. Client overlap cannot identify server lock ownership.
Purchases reduced the offer list from 34 to 22 while controls stayed at 34. A smaller payload could mask a slowdown. History has just 48 samples
per run. These results establish neither capacity nor a regression budget.

## Reproduction

Follow the [run guide](../RUNNING.md#mixed-workload-pilot). The command below
lists all accepted IDs in execution order. Substitute the corresponding
local IDs for a fresh series. The analyzer reads local JSON and raw samples
and prints per-run p50, p95, resource peaks and paired p95 differences.

```sh
node infrastructure/compare-mixed.mjs mixed-full-a-default-1798271910515 mixed-full-b-default-1798272305289 mixed-full-c-default-1798272700876 mixed-full-b-default-1798273096143 mixed-full-c-default-1798274118303 mixed-full-a-default-1798274514091 mixed-full-c-default-1798274909362 mixed-full-a-default-1798275304819 mixed-full-b-default-1798275700035
```

Excluded mixed-full-c-default-1798273492313 in round two. It delivered
299 profiles and dropped one start. VU samples showed a 216.51 s gap
of unknown origin. The runner failed and cleaned up. Repeated C on a
fresh instance before A. The interruption limits comparability in round two.
