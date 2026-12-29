# Rolnopol performance engineering roadmap

**Stage 14 closed.** The [case study](reports/local-ai.md) explains why local diagnosis remains experimental. Use the [Codex skills](AGENT_SKILLS.md) for supervised performance engineering.

On 2026-12-27 the public Pages index linked [attempt 1](https://dominikrzywon.github.io/rolnopol-performance-tests/runs/51767111775-1/report.html) and [attempt 3](https://dominikrzywon.github.io/rolnopol-performance-tests/runs/51767111775-3/report.html). Both returned HTTP 200. Both used browsing on b031ff9 with cloud export enabled. The newer diagnostic code still needs a fresh opted-in export.

Regenerated the current cloud dashboards locally (22 load panels and seven pressure panels). Hosted import remains pending.

## Start a session

1. Read [AGENTS.md](../AGENTS.md), this checkpoint and the relevant [decisions](DECISION_LOG.md). Check `git status -sb` and the current files before relying on the snapshot below.
2. The agent explains the design in Polish, implements it and verifies the results. Walk the learner through the relevant code, trade-offs and evidence for review. Skip quizzes and leave exercises only by explicit agreement. Keep project files in English.
3. Use the [case catalog](TEST_CASES.md) for scenario IDs, [test plan](TEST_PLAN.md) for verification, [coding standards](CODING_STANDARDS.md) for structure and [skills catalog](AGENT_SKILLS.md) for task-specific guidance.

## Current checkpoint

### Stage 14 closeout — Codex workflows

Retained the manual offline experiment for reproduction. No further
local model development is planned. Extended run analysis and scenario
review and added design, bottleneck, regression and reporting skills.
The pilot measured Qwen classification only. Codex skill effectiveness
has not been benchmarked. Resume with the next engineering question.

### Stage 14.3 — Diagnostic evaluation

On 730546c plus local changes the first synthetic batch scored 1/6.
All six answers repeated twice. Missing metrics led to an unsupported
claim. Keep deterministic reports as the default. No reviewer time study
was run. Use fresh cases for any future prompt changes.

### Stage 14.2 — Offline assistant

Verified the [local commands](RUNNING.md#optional-offline-diagnosis) with
two archived inputs and no new load. [Development results](STAGE_14.md#142--add-one-local-assistant)
include three rejected pair classifications. Exclude both runs and their
derivatives from independent evaluation. Keep inference manual.

### Stage 14.1 — Offline replay

On e5f3fe4 with local Stage 14.1 changes, Node 26.14.0 on Windows
reproduced both [Stage 8 archives](reports/stress-and-spike.md) including
phase and recovery data. Peak HTTP 200 counts were 200/480 and 480/480.
See [replay commands](STAGE_14.md). No new load or model inference.
Keep paid services and cloud export off.

### Infrastructure review — 2026-12-29

On 4ae3540 plus the local readability and infrastructure changes, repeated
Volume 10 (1798570246925) and the breakpoint pilot (1798570268778)
under the same application, environment and workload settings recorded
below. Volume completed 30 transfers, 99 requests and 202 passing checks.
The pilot completed 18 transfers, 120 requests and 272 passing checks
with zero dropped starts. Both passed their thresholds and produced
eight resource series. The final PromQL formatting was checked offline
against the previous queries for 18 profile and range combinations.

All 37 [infrastructure tests](RUNNING.md#infrastructure-tests) passed.
Offline replay reproduced the three Stage 12 holdouts and all three
available pilot analyses. New workload and analysis fingerprints still
require separate evidence for future performance comparisons.

### Readability review — 2026-12-29

Grouped requests, measurements, checks and guards in the shared journeys
and write scenarios. A simulated VU switching between replacement streams
reused the sender token for the buyer on 4ae3540. Separate role caches
passed the same simulation. The issue was reproduced offline only.

Local checks used 4ae3540 plus the working-tree review changes, Rolnopol
1.128.0 (224c68d), Node 26.14.0, k6 2.4.0, Docker Engine 29.10.2 and
Compose 5.8.1 on Windows with Linux containers (12 shared CPUs,
16,700,416,000 bytes). Each profile used a fresh internal network.
Volume used immediate persistence. Other runs used defaults. Volume,
mixed B and the breakpoint pilot used local monitoring and a ledger probe.
The pilot limited each of the app and generator to 2 CPUs and 512 MiB.

| Profile                          | Iterations | HTTP requests | Passing checks |
| -------------------------------- | ---------: | ------------: | -------------: |
| Health                           |          5 |             5 |             10 |
| Session                          |         20 |            88 |            176 |
| Transfer smoke                   |          5 |            15 |             34 |
| Purchase smoke                   |          3 |            22 |             48 |
| Purchase race                    |          1 |            24 |             53 |
| Volume 10 (1798568882430)        |         30 |            99 |            202 |
| Mixed B (1798569045234)          |        110 |           150 |            308 |
| Breakpoint pilot (1798569191186) |         18 |           120 |            272 |

All configured thresholds passed. Neither arrival-rate run dropped starts.
The pilot recorded 46 logins versus 43 in the Stage 11 pilot. All other
operation counts matched, including 18 transfers. Login counts depend on
which VU serves each pair.

### Stage 13 — Portfolio published on 2026-12-28

Deployment [52380011468](https://github.com/DominiKrzywon/rolnopol-performance-tests/actions/runs/52380011468) published e8c0e2a. See [implementation and verification](STAGE_13.md#verification-record). The two retained browsing reports are independent of the local spike comparison.

### Pre-portfolio code review — 2026-12-28

Shared registration and sign-in in [auth.ts](../tests/journeys/auth.ts)
and transfer pair preparation in [financial.ts](../tests/journeys/financial.ts).
The runner validates profiles before archiving the app. New JSON summaries
omit setup accounts. Archived reports may still contain test credentials.

Local verification used tests 71044f6 plus these working-tree changes,
Rolnopol 1.128.0 (224c68d), Node 26.14.0, k6 2.4.0 and Docker Desktop
29.10.2 (12 CPUs, 16,700,411,904 bytes). Each smoke profile ran on an
isolated Compose network with default persistence.

| Profile                           | VUs | Iterations | Requests | Passing checks |
| --------------------------------- | --: | ---------: | -------: | -------------: |
| Health                            |   1 |          5 |        5 |             10 |
| Session before and after, per run |   4 |         20 |       88 |            176 |
| Transfer                          |   1 |          5 |       15 |             34 |
| Purchase                          |   1 |          3 |       22 |             48 |
| Reset                             |   4 |         20 |       88 |            176 |

All five profiles passed their thresholds. The reset restored the initial
user count (18 → 22 → 18). All 11 entry points loaded with `k6 inspect`.
A local dry run matched runner behavior for 38 argument sets against
71044f6. Longer profiles were not measured. Keep Stage 12 evidence tied
to its original revision and fingerprints.

### Stage 12.5 — Local threshold review complete

The [review](reports/baselines.md#threshold-decision) keeps both streams
advisory. CI checks the published calculations. Hosted repeatability,
failure uploads after the workflow update and a real slowdown remain open.

### Stage 12.4 — Local holdouts verified

The [three holdouts](reports/baselines.md#local-validation) on 7efcfc8
produced zero warnings. The hosted pilot verified offline and was correctly
classified as incomparable with the local series. Hosted repeatability and
detection of a real application change remain open.

### Stage 12.3 — Local repeatability measured

Five sequential full C runs passed across two sessions on 7efcfc8.
The [report](reports/baselines.md) records profile and offers relative MAD
of 2.83% and 5.50%, respectively. Raw sample calculations reproduced
the reported p95 values. The manual hosted workflow passed local actionlint.
The [first hosted attempt](https://github.com/DominiKrzywon/rolnopol-performance-tests/actions/runs/52146914801/job/161248604054)
stopped at the write probe before k6 ran. The updated workflow uses group
inheritance and records diagnostics before the probe. The [hosted pilot](reports/baselines.md#hosted-pilot)
passed on 756dc78. Hosted variability and false alarm rates remain unknown.

### Stage 12.1–12.2 — Full C pilot verified

The [Stage 12 pilot](STAGE_12.md#local-pilot) reconciled all 670 requests,
610 iterations and 1,348 checks with verified cleanup. The new
[offline verifier](RUNNING.md#full-c-reference-evidence) checks archives
and reference compatibility. All 20 infrastructure tests passed. Neither
the pre-manifest run nor the dirty pilot qualifies for the reference series.
Hosted repeatability and latency budgets remain open.

### Stage 11 complete — Soak, breakpoint and recovery

The [Stage 11 review](STAGE_11.md#115--close-the-stage) records the
observed operating range and remaining uncertainty. At 0.25 transfers/s
both runs completed all scheduled transfers with rising ledger wait.
At 0.30/s the queue grew before the VU cap and timeout. Recovery at
0.15/s returned to reference latency after drain.

### Stage 11.2–11.3 — Soak observations

Both C/B pairs passed. The [soak report](reports/soak.md) records the first
30-minute comparison and the 10-minute pilot. The reverse pair was deferred.

### Stage 11.1 complete — Soak calibration

The [calibration report](reports/soak-calibration.md) records two successful
300 s references and three simulated stops with verified cleanup. Use
[test:soak](RUNNING.md#soak-calibration) with local monitoring. Mixed results
include p99 and sample counts. The dashboard switches between p95 and p99.
Calibration used the 50 s and 300 s profiles with 2 CPUs and 512 MiB
per service. The longer profiles used the same limits.

### Stage 10.7 complete — Mixed monitoring

The [dashboard](../monitoring/dashboards/mixed.json) separates base reads, replacement reads and writes. Verified the three first-round [archived runs](reports/mixed-workload.md) through the Grafana data source. The manual walkthrough covered all three variants. Traffic counters now use blue and error counters turn red at one.

On 2026-12-26 (A and B) and 2026-12-27 (C), the manual series used tests
3bc45e5 with a local dashboard color change by B. Fresh local Rolnopol
1.128.0 (224c68d) instances used the [full comparison](reports/mixed-workload.md)
settings, default persistence and limits, k6 2.4.0, Node 26.14.0, Docker
Engine 29.10.2 and Compose 5.8.1. The local Linux engine on Windows reported
12 shared CPUs and 16,700,420,096 shared bytes at review. Prometheus and
Grafana ran locally. All 3952 checks passed across 1964 HTTP requests.
No HTTP failures, dropped starts or interruptions occurred.

| Run ID                             | Profile p95 ms | Offers p95 ms | Account p95 ms | History p95 ms | Peak app MB |
| ---------------------------------- | -------------: | ------------: | -------------: | -------------: | ----------: |
| mixed-full-a-default-1798277369485 |           5.82 |          5.91 |           5.11 |           5.54 |       68.85 |
| mixed-full-b-default-1798278116410 |           5.51 |          6.41 |           6.00 |           5.41 |       70.16 |
| mixed-full-c-default-1798359750016 |           5.46 |          5.88 |           5.66 |           4.78 |      133.38 |

C completed one 4.71 ms profile request 445 ms after the 300 s window.
The manual observations remain separate from the nine-run comparison,
which requires zero late completions. The higher sampled memory peak in C
warrants tracking over longer intervals. The single peak cannot establish
a growth trend.

### Stage 10.6 complete — Repeated comparison

[Nine runs](reports/mixed-workload.md) passed after one excluded C attempt. No read p95 rose above both controls consistently. Keep the 50 s pilot for calibration.

### Stage 10.3–10.5 complete — Mixed pilot

[PERF-011 pilot results and environment](MIXED_WORKLOAD.md#pilot-results)
cover three local runs with 439 HTTP requests and 902 passing checks.
Reader warm-up resolved a dropped profile start. B achieved 93 reads and
seven writes. All balances and ownership checks passed. Preserve the 50 s
time unit when extending duration and scale data budgets separately.
See [run commands](RUNNING.md#mixed-workload-pilot).

### Stage 10.2 complete — Independent reads

[Four read groups](../tests/journeys/browsing.ts) now run individually.
Session still adds history after the three browsing reads. Group and check
names matched archived JSON for all three profiles.

On 2026-12-25, tests ed903fd with local Stage 10.2 changes ran sequentially
on fresh Rolnopol 1.128.0 (224c68d) instances. Node 26.14.0, k6 2.4.0,
Docker Engine 29.10.2, Compose 5.8.1, Linux containers on Windows, 12 shared
CPUs, 16,700,407,808 bytes shared memory, no service limits, internal network,
default app settings and no telemetry export.

| Profile                                    | Iterations | HTTP requests | Passing checks |
| ------------------------------------------ | ---------: | ------------: | -------------: |
| Session, 4 VUs × 5 rounds                  |         20 |            88 |            176 |
| Closed, 2 VUs, 3 s pause, 60 s             |         40 |           124 |            248 |
| Arrival, 2 starts per 3 s, cap 2 VUs, 60 s |         41 |           127 |            254 |

All thresholds passed with zero HTTP failures, interruptions or dropped
starts. Arrival again exceeded the nominal 40 by one. A boundary start is
plausible but unconfirmed. Guard writer indices before sending requests.
Type checking, lint and formatting passed. Stress and spike were not rerun.

### Stage 10.1 — Design proposed

The [experiment plan](MIXED_WORKLOAD.md) defines the traffic unit, controls, data budgets and reporting rules. The pilot and measurements are pending.

### Stage 9.5–9.7 complete — History volume, monitoring and report

[Stage 9 results and environment](reports/stateful-workflows.md) cover
PERF-010 at four history sizes in both orders. Median transfer time grew
from 4.15–4.37 ms to 43.36–44.50 ms with immediate writes. All eight
runs passed. Use `npm run test:volume -- 1000` with local monitoring.
The Writes and data volume dashboard supports monitored purchases,
transfers and volume runs. Longer observations and latency budgets are open.

### Stage 9.4 — Monitored write scaling

The [write scaling report](reports/write-scaling.md) records eight dedicated
runs, versions and configuration. PERF-007 and PERF-008 passed 1248 checks
across 576 requests and 180 transactions. With default persistence, median
ledger wait rose from about 3 to 11 seconds as concurrency doubled. Each
operation spent about four seconds awaiting financial persistence. With
zero debounce, median waits stayed below 3 ms in these paced runs.
Use `npm run test:writes -- transfer small default` with local monitoring.

### Stage 9.3 — Field purchases and transfer delay comparison

On 2026-12-25, tests 07a0683 plus local Stage 9.3 changes ran sequentially
on fresh dedicated Rolnopol 1.128.0 (224c68d) instances. Node 26.14.0, k6
2.4.0, Docker Engine 29.10.2, Compose 5.8.1, Linux containers on Windows,
12 shared CPUs, 16,700,407,808 bytes shared memory, no service limits,
internal network, default API limiter, no telemetry export. One run per
profile. See [purchase workload](TEST_PLAN.md#purchase-workload).

| PERF-008 | Sales | HTTP | Checks | Median ms |   p95 ms |    TPS |
| -------- | ----: | ---: | -----: | --------: | -------: | -----: |
| 1 VU     |     3 |   22 |     48 |   4043.71 |  4044.34 | 0.2123 |
| 2 VUs    |    10 |   56 |    120 |   7082.59 |  7633.77 | 0.2474 |
| 4 VUs    |    20 |  112 |    240 |  15158.58 | 15218.26 | 0.2475 |

PERF-009 passed 53 checks across 24 requests. One sale (200, 4044.63 ms)
and one unavailable offer (404, 4044.86 ms) left the field with the winner.
Seller, winner and other buyer held 25, 0 and 25 ROL respectively. Client
start gap at most 2.38 ms and overlap at least 4042.48 ms. Excluded an
initial setup failure caused by expecting 201 for listing a field. The
pinned app returns 200. All four final profiles passed every threshold.

PERF-007 with two VUs and ten transfers each measured 7014.52 ms median
and 0.2495 TPS at default settings. Setting JSON_DB_WRITE_DEBOUNCE_MS=0
gave 6.39 ms and 2.2029 TPS. Four VUs with zero delay gave 8.61 ms and
4.3927 TPS. Use the previous checkpoint for the four-VU default reference.
All three runs passed. The override applies across JSON files. The shared
ledger lock remains active. One-second pacing constrains the zero-delay
results. The experiment identifies a major delay contribution without
establishing maximum throughput or isolating individual writes.

### Stage 9.1–9.2 — Transfer data and PERF-007

On 2026-12-25, tests a54efc5 plus local transfer changes ran sequentially
against fresh Rolnopol 1.128.0 (224c68d) instances. Node 26.14.0, k6 2.4.0,
Docker Engine 29.10.2, Compose 5.8.1, Linux containers on Windows, 12 CPUs
and 16,700,407,808 bytes shared without service limits. Internal network,
default API and JSON write settings, no telemetry export. See the
[transfer workload](TEST_PLAN.md#transfer-workload) for timing and pacing.

| Profile    | VUs | Transfers | HTTP | Checks | Median ms |   p95 ms |    TPS |
| ---------- | --: | --------: | ---: | -----: | --------: | -------: | -----: |
| smoke      |   1 |         5 |   15 |     34 |   4009.99 |  4012.10 | 0.2078 |
| small      |   2 |        20 |   40 |     88 |   7017.04 |  7074.28 | 0.2494 |
| concurrent |   4 |        40 |   80 |    176 |  15033.66 | 15044.94 | 0.2494 |

All thresholds and balance checks passed with zero HTTP failures. Verified
JSON counts, HTML output and Compose cleanup. Excluded an initial smoke
calibration with funding in the first iteration and a five-second timeout.
The shared ledger queue and one-second JSON write debounce could explain
the similar throughput at two and four VUs. Repeat with monitoring and a
controlled write-delay comparison before attributing cause. One run per
final profile provides exploratory evidence only.

### Optional Cloud export for pressure profiles

Local test:cloud now accepts stress, spike and capacity. The export keeps
phase labels and dashboard:cloud builds both imports. Verify hosted import
and receipt with the next authorized Cloud run using the [cloud export steps](RUNNING.md#optional-grafana-cloud-export).

### Stage 8.9 — Phase tables and sustained recovery

Tests 53993b9 plus local analysis changes reused the three archived
[Stage 8 recordings and environment](reports/stress-and-spike.md).
The local pressure dashboard filters tables by phase. Recovery offsets
in seconds (functional / performance / sustained) were stress 1 / 3 / 3
(88 of 91 windows), spike 0 / 12 / unconfirmed (27 of 91), capacity
0 / 0 / 0 (91 of 91). Archived recalculations are in recovery.json beside
the original summaries. New runs include the fields in phases.json.

### Stage 8 complete — Stress, spike and recovery

The [local report](reports/stress-and-spike.md) records the verified
2026-12-25 runs, environment and excluded attempts. Stress reached the
first 429 at four VUs. Stress and spike each accepted 200 of 480 reads
in the eight-VU hold. Raising only the dedicated API limit to 300 per
30 seconds allowed all 480 reads. First qualifying recovery windows
started at +3 s, +12 s and +0 s respectively. No 5xx occurred. Maximum
capacity and repeatable latency thresholds remain open. The local profiles
require monitoring and remain outside CI.

### Stage 8.1 — Local reference

On 2026-12-25, three sequential monitored runs used fresh Rolnopol 1.128.0
instances (224c68d), tests bdadd71 (local Stage 8 changes in progress,
unchanged browsing workload), Node 26.14.0, k6 2.4.0, Docker Engine 29.10.2,
Compose 5.8.1, Linux containers on Windows, 12 shared CPUs and 16,700,420,096
bytes of shared memory without per-service limits. Internal Compose network,
Prometheus 3.5.1, Grafana 12.3.1, nginx 1.28.2, two-second telemetry targets.
Each run used two constant VUs, three sequential reads and a three-second
pause for 60 seconds. Each passed all thresholds with 40 iterations, 124
requests, 248 passing checks, no HTTP failures and eight resource series.

| Browsing run           | Profile p95 ms | Offers p95 ms | Account p95 ms | Peak app CPU % | Peak k6 CPU % |
| ---------------------- | -------------: | ------------: | -------------: | -------------: | ------------: |
| browsing-1798196533518 |           8.73 |          8.63 |           5.70 |          12.40 |          4.29 |
| browsing-1798196609901 |           8.82 |          7.28 |           5.09 |          16.98 |          2.82 |
| browsing-1798196686025 |           8.68 |          7.68 |           2.92 |          13.60 |          4.61 |

Final per-operation HTTP 200 percentiles cover 40 samples each. These
observations provide context for the ramp, not regression thresholds.

- Stages 0–3 complete. PERF-001 through PERF-005 passed. Health now runs in the VU function, pauses outside the group and exports its own summary. The financial API module and VS Code settings are tracked.
- Local verification on 2026-12-21 used Rolnopol 1.128.0 (`224c68d`), tests `d407373` plus the local health fix, Node 26.14.0, k6 2.4.0 and Docker 29.10.2 on an internal Compose network. Docker reported 12 CPUs and 16,700,407,808 bytes of memory shared across workloads. Compose sets no per-service limits.
- Type checking, lint and formatting passed. Both npm test commands exited 0 with fresh JSON and HTML reports and all thresholds passing. Health ran 1 VU × 5 iterations with 5 requests and 10 successful checks. Average group duration was 2.23 ms and average iteration duration was 1002.86 ms with a one-second pause.
- Browsing ran twice on separate instances with 4 VUs × 5 iterations. Both runs completed 20 iterations, 68 requests and 136 successful checks with no HTTP failures. Each included four registrations, four logins and 20 reads each of profile, offers and financial account.

### Stage 4 complete

- [x] Verify clean startup, readiness and repeatable session counts with `npm run test:session` twice. Archive reports between runs.
- [x] Verify failure cleanup. A temporary Compose override pointed k6 at a missing script after readiness. The runner exited 1 and left no smoke containers or networks.
- [x] On 2026-12-22, `npm run test:reset` read 18 → 22 → 18 users from the container JSON file across registration and recreation. Local internal Docker Compose, Rolnopol 1.128.0 (224c68d), k6 2.4.0, tests 372b444 plus local reset runner, 4 VUs × 5 iterations. Both counts are now asserted automatically. A simulated 18 → 22 → 22 failed with exit code 1.
- [x] Documented storage and rate limits in TEST_PLAN.md.

### Stage 5 complete

- Local Docker 29.10.2, internal Compose network, Rolnopol 1.128.0 (224c68d), k6 2.4.0, tests 372b444 plus local reset and paced browsing changes. The first `npm run test:load` used 2 constant VUs for 60 s with a 3 s pause. All thresholds passed with 40 completed iterations, zero interruptions, 120 reads, two registrations, two logins and 248 successful checks. Total duration including setup and finish was 67.37 s (1.84 HTTP requests/s). Treat this as a workload check only.
- On 2026-12-22, the same local setup (372b444 plus local arrival changes) ran npm run test:arrival with two preallocated VUs capped at two, 2 starts per 3 s for 60 s and 15 s graceful stop. Target 40 iterations, observed 41, zero dropped or interrupted. A start at the time boundary is plausible but unconfirmed. Two registrations, two logins and 123 reads yielded 127 requests, 254 successful checks and 1.923 HTTP requests/s including setup. All thresholds passed.

- On 2026-12-22, local internal Compose (Docker 29.10.2), Rolnopol 1.128.0 (224c68d), k6 2.4.0 and tests 439af03 plus local journey and arrival changes passed all thresholds. Session smoke (4 VUs × 5) included 20 PERF-006 reads, 88 requests and 176 successful checks. The unchanged one-minute loads above reproduced 40 iterations / 124 requests / 248 checks (closed) and 41 / 127 / 254 (open, zero dropped). Both kept three reads per iteration.

### Stage 6 complete

- On 2026-12-22, tests d04f0d6 plus local monitoring changes ran against Rolnopol 1.128.0 (224c68d), Node 26.14.0, k6 2.4.0, Docker Desktop 29.10.2 (12 CPUs, 16,700,407,808 bytes shared, no service limits). Internal test and telemetry networks, Prometheus 3.5.1, Grafana 12.3.1, nginx 1.28.2, two-second scrape and push intervals.
- Closed browsing-1797970918512 (2 VUs, 3 s pause) and open arrival-1797971029976 (2 starts per 3 s, cap 2 VUs) each ran for 60 s plus setup and completion. Both produced 40 iterations, 124 requests, 248 passing checks, no HTTP failures or interruptions and matching Prometheus counters. Zero dropped starts. Overall HTTP rates were 1.844 and 1.878/s respectively. Smoke and session passed with 5 and 88 requests.
- Verified eight resource series per run and queried all 14 provisioned panels through the Grafana API after recreating the stack. The first run survived recreation. Sampled app / generator CPU peaks were 13.24 / 3.98% and 13.33 / 2.03% of one core. Approximate memory peaks were 122 / 20 MB and 73 / 20 MB. Peak outgoing 15 s rates were 6.33 / 2.74 and 6.44 / 3.29 kB/s.
- In the closed run the highest cumulative profile p95 (11.39 ms at about 44 s) preceded the sampled app CPU maximum (53 s). No evidence that CPU caused the latency change. This validates telemetry only. Monitoring overhead and regression budgets remain unmeasured. See [monitoring limitations](TEST_PLAN.md#monitoring).

- Dashboard follow-up on 2026-12-22 with the same local setup, versions and workloads (d04f0d6 plus monitoring and dashboard changes). Both browsing-1797971780515 and arrival-1797971857165 recorded 40 iterations, 124 requests, 248 passing checks and zero HTTP failures. No dropped starts. Verified the new bar gauges and the four-run Prometheus table in Chrome. The dashboard now has 16 panels. Browser verification overlapped the second test, so avoid using its timings as a baseline.

- Local monitoring now retains 30 days. Use [Grafana Builder](RUNNING.md#explore-in-builder-mode) for interactive cloud queries. All four existing runs survived the retention change.

### Stage 7 local verification

On 2026-12-23, tests `5242505` ran from an isolated copy against Rolnopol 1.128.0 (`224c68d`), Node 26.14.0, k6 2.4.0, Docker Desktop 4.103.0, Engine 29.10.2 and Compose 5.8.1. The Linux engine shared 12 CPUs and 16,700,407,808 bytes with other workloads including local monitoring. Internal Compose network, no service limits, no telemetry export.

- Health (1 VU × 5) and session (4 VUs × 5) passed with 5/88 requests and 10/176 passing checks respectively.
- Closed browsing (2 VUs, 3 s pause, 60 s) produced 40 iterations, 124 requests, 248 passing checks and 1.844 HTTP requests/s. Arrival (2 starts per 3 s, cap 2 VUs, 60 s) produced 41 iterations, 127 requests, 254 passing checks, 1.923 HTTP requests/s and zero dropped starts. Rates include setup. All four runs had zero HTTP failures. These are workload checks only.
- The new summary verified all four report pairs. An isolated copy with the new runner and a deliberately impossible health threshold (`count==6` for five probes) returned k6 status 99 and runner exit 1. HTML and JSON survived. The summary identified the threshold and exited 1. No smoke containers or networks remained. Missing reports and a missing threshold were rejected separately.
- [Hosted CI on 460bd22](https://github.com/DominiKrzywon/rolnopol-performance-tests/actions/runs/51404144139) passed quality and smoke on push to main. Downloaded artifact `k6-smoke-51404144139-1` (136,222 bytes). Archive contents, deliberate failure propagation and manual profiles still need hosted review.

### Optional cloud export

On 2026-12-24, GitHub Actions ran tests `39b0eff` on Ubuntu 24.04 with Rolnopol 1.128.0 (`224c68d`), k6 2.4.0, isolated Compose and Prometheus 3.5.1 forwarding enabled. Both jobs reported eight resource series, zero interrupted iterations and a drained remote write queue. The Grafana Cloud screenshot shows both series with totals consistent with the hosted logs. Builder replaces the custom Prometheus console.

- [Closed load](https://github.com/DominiKrzywon/rolnopol-performance-tests/actions/runs/51537091211) — `browsing-1798097685980`, 2 VUs with 3 s pauses for 60 s, 40 iterations and 124 requests.
- [Arrival](https://github.com/DominiKrzywon/rolnopol-performance-tests/actions/runs/51537442810) — `arrival-1798097823408`, 2 starts per 3 s for 60 s capped at 2 VUs, 41 iterations and 127 requests.

On 2026-12-23, tests `460bd22` plus local cloud changes ran against Rolnopol 1.128.0 (`224c68d`) on Docker Desktop 4.103.0, Engine 29.10.2, Compose 5.8.1, 12 CPUs and 16,700,407,808 bytes shared without service limits. Node 26.14.0, k6 2.4.0, nginx 1.28.2, two Prometheus 3.5.1 instances, two-second sampling targets. The application stayed on an internal network. A disposable test copy allowed a local HTTP receiver with dummy credentials in place of Grafana Cloud HTTPS.

- Closed `browsing-1798050138183` (2 VUs, 3 s pause, 60 s) produced 40 iterations, 124 requests, 248 passing checks and 1.845 HTTP requests/s including setup.
- Open `arrival-1798050237495` (2 starts per 3 s, cap 2 VUs, 60 s) produced 41 iterations, 127 requests, 254 passing checks, 1.923 HTTP requests/s including setup and zero dropped starts.
- Both runs had zero HTTP failures. Receiver counts matched JSON. Each exported 45 series including eight Docker series. Temporary stacks were removed. The original monitoring stack remained running.
- Verify cloud authentication, the imported 16-panel dashboard and Explore totals against JSON on the first opted-in run. Track the k6 warning about removal of experimental Prometheus output in v3 before upgrading.

## Stage 7 implementation plan

### 7.1 Quality checks

- Add `.github/workflows/ci.yml` for pull requests and pushes to `main`. Use a fresh Linux runner, read-only repository access, a 10-minute job timeout and Node.js 26.
- Run `npm ci`, then `npm run typecheck`, `npm run lint` and `npm run format:check` as separate steps. Require this job to pass before starting Docker.
- Verify that a temporary formatting error blocks smoke execution and that restoring the file clears the failure.

### 7.2 Isolated smoke runs

- Check out the tests and [Rolnopol](https://github.com/jaktestowac/rolnopol) into separate directories. Use the full app commit from [the shared revision](../infrastructure/app.mjs) and set `ROLNOPOL_REPO` to the absolute app checkout path. Verify that `git archive` can read that revision and the k6 container can write to the mounted report directory on Linux.
- Allow 15 minutes for the smoke job. Run `npm run test:smoke` followed by `npm run test:session` in the test checkout. Both commands reuse build paths. Each starts a fresh app on an internal Compose network and tears it down in `finally`.
- Verify [expected counts](TEST_CASES.md) and all thresholds in fresh summaries. Health should produce 5 iterations, 5 requests and 10 checks. Session should produce 20 iterations, 88 requests and 176 checks. Require zero HTTP failures and all checks passing. Use these runs to verify correctness. Defer latency budgets to Stage 12.

### 7.3 Evidence and failure handling

- Write a job summary per executed scenario with status, iterations, requests, checks, HTTP failures and failed thresholds. Distinguish skipped tests and missing reports from measured zeros.
- Even on failure, upload available files from `results/smoke/` by name (`report.html`, `summary.json`, `session.html`, `session.json`) plus run metadata. Exclude the app archive. Identify artifacts by run ID and attempt. Start with 14 days of retention.
- Record the app version and SHA, test SHA, workload, runner OS, CPU and memory, service limits, Node.js, Docker, Compose and k6 versions. Fail a successful test step's job if expected evidence is missing.
- On a temporary branch, make the health iteration threshold impossible without changing the workload. Confirm the job fails, the summary identifies the threshold, available reports survive and no test containers or networks remain. Restore the threshold and record links to both runs in the checkpoint.

### 7.4 Manual load profiles

- Add a separate `workflow_dispatch` workflow with a fixed choice of `test:load` or `test:arrival`. Map each choice to its existing npm command. Keep the dedicated app, one-minute workloads, two-VU cap and 15-minute job timeout. Accept no custom target or load parameters.
- Verify each profile once. Archive its HTML and JSON from `results/load/` with the same metadata. Report achieved rate, completed iterations and dropped starts where applicable. Reconcile counts using the [test plan](TEST_PLAN.md).

### 7.5 GitHub Pages preview

Run 51767111775 on b031ff9 stored attempt 1 in report-history before Pages returned HTTP 404. Attempt 2 reran closed browsing on Ubuntu 24.04 with Rolnopol 1.128.0 (224c68d), k6 2.4.0, internal Compose and cloud export (2 VUs, 60 s, 3 s pause). Run browsing-1798193299257 completed 40 iterations and 124 requests with eight resource series. Remote write failed with no recorded receiver status. Verify the Pages source and run Redeploy report history on main. Check the next cloud run for receiver diagnostics.

Implemented opt-in publication in Manual load. Local verification used the two archived Stage 7 cloud simulation reports, synthetic Actions metadata and a disposable Git remote. Two sequential publications retained both run paths, and retrying the second produced no duplicate commit. Chrome rendered both filtered cards and both interactive reports. Altered HTML, unexpected metadata and text in numeric samples failed validation. Hosted deployment and branch permissions still need verification. See [setup and retry instructions](RUNNING.md#github-pages-reports).

After verifying CI evidence, build a static report index from selected successful runs on `main`. Review the first export for sensitive data before enabling automatic deployment. Publish only approved k6 HTML and sanitized metrics and metadata. Keep raw artifacts, Prometheus and Grafana out of the site.

Store selected reports under stable run and attempt IDs. Rebuild the index from retained history on each deployment. Verify that two reports remain accessible in a browser without Docker after a second deployment. Show workload, revisions and environment beside each result. Offer side-by-side comparisons only for matching workloads and comparable environments. Reserve regression claims for Stage 12 and the portfolio case study for Stage 13.

## Next stages

| Stage                         | Learning goal and work                                                                                                                                       | Completion evidence                                                                               |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| 4. Reproducible environment   | Verify clean startup, data reset, failure cleanup and repeatability. Document rate limits, JSON persistence and resource settings.                           | Two isolated runs with matching counts and a verified cleanup path.                               |
| 5. Average load               | Model user journeys, pacing and think time. Compare closed VU and open arrival-rate executors. Include PERF-006 transaction history as a separate operation. | A workload model with predicted and achieved rates, dropped iterations and explained differences. |
| 6. Monitoring                 | Connect k6 to Prometheus and provision Grafana dashboards. Track endpoint latency, throughput, errors, VUs and application and generator resources.          | Recreate dashboards from Git and correlate one run with CPU, memory and network usage.            |
| 7. GitHub Actions             | Automate quality checks and isolated smoke runs. Add bounded manual profiles, timeouts, cleanup, HTML/JSON artifacts and job summaries.                      | A passing run and a deliberate threshold failure that propagates to CI.                           |
| 8. Stress and spike           | Increase load gradually and abruptly. Measure recovery and distinguish HTTP 429 responses from resource saturation.                                          | Compare observed limits, recovery time and generator headroom.                                    |
| 9. Stateful workflows         | Prepare isolated buyers, sellers and transfer pairs. Model writes, data growth, token lifetime and cleanup.                                                  | Repeatable purchase and transfer flows with verified business outcomes.                           |
| 10. Mixed workload            | Combine reads and writes with documented traffic assumptions.                                                                                                | Compare planned and achieved operation shares and request rates.                                  |
| 11. Soak and breakpoint       | Define resource budgets, stop conditions and longer observations.                                                                                            | Evidence of stability or degradation, with safe termination and cleanup.                          |
| 12. Baselines and regressions | Repeat comparable runs, measure variance and assess hosted versus dedicated runners.                                                                         | Versioned run metadata, comparison rules and reviewed latency thresholds.                         |
| 13. Portfolio                 | Extend the Pages report index with verified results, diagrams and a diagnostic case study.                                                                   | Reproducible English walkthrough with measured evidence and limitations.                          |
| [14. Local AI](STAGE_14.md)   | Evaluate local diagnosis, test design, review and reporting against known cases.                                                                             | Compare accuracy, time and memory with a model-free workflow. No paid services.                   |

## Operating rules and handoff

- Generate load only against dedicated local or CI instances. Keep heavy experiments manual and bounded. Use the committed app snapshot to isolate the learner's E2E data.
- Keep native k6 groups and checks in tests. Export raw HTTP functions from domain modules. Default to status plus one business outcome. Derive deterministic counts from workload constants.
- Treat smoke runs as correctness evidence. Record actual measurements with app and test revisions, environment and workload. Preserve reports before rerunning when comparisons matter.
- At the end of each stage, update the resume line and checkpoint. Record completed IDs, verification results, open issues and the next implementation step. Keep the detailed history in Git. Summarize what changed, how to run it and what the learner practiced.
