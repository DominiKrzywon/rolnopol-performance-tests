# Stage 11.4 — Transfer pilot

On 2026-12-27 run `breakpoint-pilot-default-1798381149926` used 6e294f2
with local Stage 11.4 and monitor changes, Rolnopol 1.128.0 (224c68d),
k6 2.4.0, Node 26.14.0, Docker Engine 29.10.2 and Compose 5.8.1. Linux
containers on Windows shared 12 CPUs and 16,700,407,808 bytes. App and
generator each had 2 CPUs and 512 MiB. The dedicated instance used default
persistence and limits, an internal network, ledger probe, local Prometheus
and Grafana. Eight VUs served eight pairs funded with 12 ROL each.

The [pilot](../RUNNING.md#transfer-breakpoint) passed 266 checks over 117
HTTP requests. All 18 transfers settled. Zero HTTP failures, dropped starts
or interrupted iterations occurred. Eight Docker series were present.
The runner removed the app and project network. The analyzer ran on
the saved samples after the pilot.

| Phase  | Starts | Completed in 40 s | Pending at 40 s | Drain s | p50 ms | p95 ms | p99 ms |
| ------ | -----: | ----------------: | --------------: | ------: | -----: | -----: | -----: |
| 0.30/s |     12 |                 9 |               3 |   9.124 |   7733 |  12087 |  12382 |
| 0.15/s |      6 |                 6 |               0 |       0 |   4012 |   4017 |   4018 |

Percentiles include completions during drain. The lower rate began 35 s
after the high-rate window ended. Median ledger hold across phases was
4009 ms. The three outstanding requests cleared before recovery. With one
window per phase and sparse samples, the sustained breakpoint and recovery
relative to a fresh low-rate reference remain open.

## First 200 s sweep

The user ran levels 3–6 sequentially on 2026-12-27 with the same local
Stage 11.4 test revision and dedicated configuration described above.
Each instance started with eight fresh pairs. The first three runs passed
284, 304 and 324 checks respectively with zero HTTP failures or drops.

| Run ID                             | Offered TPS | Confirmed / planned | p50 ms | p95 ms | Median ledger wait ms | Drain ms |
| ---------------------------------- | ----------: | ------------------: | -----: | -----: | --------------------: | -------: |
| breakpoint-3-default-1798382269039 |        0.15 |             30 / 30 |   4011 |   4019 |                 0.007 |        0 |
| breakpoint-4-default-1798382911247 |        0.20 |             40 / 40 |   4012 |   4019 |                 0.007 |        0 |
| breakpoint-5-default-1798383352743 |        0.25 |             50 / 50 |   5220 |   5409 |                  1208 |     1432 |
| breakpoint-6-default-1798383776280 |        0.30 |             37 / 60 |      — |      — |                     — |        — |

Level 5 had one outstanding request at each 40 s boundary. Median ledger
wait by window rose from 33 to 1117, 1193, 1283 and 1366 ms. Its final
transfer completed 1.432 s after scheduled demand ended.

Level 6 retained partial samples and stop.json. At 40, 80 and 120 s the
client had started 12, 24 and 36 transfers and confirmed 9, 19 and 29.
Outstanding work grew from 3 to 5 to 7 before the first dropped start.
The eight-VU cap caused dropped starts at 136.668 and 153.334 s.
Successful durations grew from 4017 to 29370 ms. At 153.335 s one POST
timed out after 30 s (k6 code 1050). The failed checks triggered shutdown.
The console reported eight interrupted iterations. The remaining planned
operations include unscheduled work. Final balances and server-side
settlement are unknown. Teardown compared against the full plan during
the abort. Its balance failures cannot establish an accounting defect.

In the first 153 s, 77 Docker samples per service showed peak CPU of
12.56% for the app and 2.45% for k6. The completion cadence is consistent
with serialized writes. The stopped run lacks server ledger timings for
the formal candidate test. Repeatability and sustained capacity remain open.

## Level 5 recovery

On 2026-12-27 the user ran `breakpoint-5-recovery-default-1798386964952`
with the same local test revision and environment as the sweep. All 400
checks passed across 184 HTTP requests and 80 confirmed transfers. There
were zero HTTP failures, dropped starts or interruptions. The final
balances matched for all 16 accounts.

| Phase              | Transfers |  p50 ms |  p95 ms |  p99 ms | Drain ms |
| ------------------ | --------: | ------: | ------: | ------: | -------: |
| Demand at 0.25/s   |        50 | 5219.25 | 5420.38 | 5443.41 |     1449 |
| Recovery at 0.15/s |        30 | 4011.78 | 4018.78 | 4021.32 |        0 |

The tenth request started at 36.001 s and returned HTTP 200 at 41.083 s.
Each demand window ended with one outstanding request. The final transfer
finished 1.449 s after the 200 s boundary. Recovery began at 235 s and
completed six requests in each of five windows with zero outstanding at
each boundary. Its p95 was within 1 ms of the level 3 reference. The
median ledger wait rose from 23.54 to 1383.47 ms across demand windows
and stayed below 0.01 ms in every recovery window. The constant backlog
kept the candidate flag false. The 35 s pause limits the observation to
recovery after drain.
