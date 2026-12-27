# Stage 11 — Soak and breakpoint

See [calibration evidence](reports/soak-calibration.md). Run manually, sequentially
on fresh dedicated local instances with default persistence and API limits.
Keep the [Stage 10 comparison](reports/mixed-workload.md) reproducible.

## 11.1 — Establish safe operating conditions

Start with a monitored 300 s C and B pair. Verify the pinned app's token
lifetime, funding and inventory constraints, disk space, container limits
and actual sample cadence. Record app and test revisions, dirty changes,
runtime versions, host resources, Compose configuration and run IDs.
Use the same settings throughout each comparison.

- Calibration caps are 2 CPUs and 512 MiB each for app and k6.
  Check headroom during setup and measurement. Recalibrate before longer
  runs if these caps constrain the reference. Record the actual enforced
  limits. Historical runs had no service caps.
- Estimate artifact space from pilot bytes per minute. Require twice the
  projected run size plus 1 GiB free and stop below 1 GiB. Set a wall
  deadline of measurement duration plus 10 minutes for setup, warm-up,
  drain and verification. Bound cleanup separately.
- Adapt the [pressure watchdog](../infrastructure/pressure.mjs). Stop on
  failed authentication, unexpected 429, three consecutive transport
  failures, more than 5% 5xx in 30 s with at least 20 requests, either
  container above 85% of its memory cap or missing telemetry for 30 s.
  Stop scheduling on the first ambiguous write or business mismatch.
  Never retry a timed-out write. Record the stop reason and last samples.
- Test normal exit, a simulated budget breach, timeout and manual interrupt
  before extending duration. Save partial evidence even without a k6 summary.
  Drain pending requests when safe, reconcile confirmed writes where possible
  and mark unknown state explicitly. Verify the dedicated containers and
  network are gone and a new instance starts cleanly.

## 11.2 — Extend PERF-011 for a soak

Do latency, memory and achieved rates drift at fixed demand? Use the
[50 s schedule](MIXED_WORKLOAD.md) with ten preallocated VUs. C replaces
writes with tagged profile reads. B performs the writes. Keep initial
inventory equal within each pair. A can help investigate a later difference.

| Duration | Cycles | Business starts per run | Base reads | B transfers | B purchases | Sender / buyer ROL |
| -------- | -----: | ----------------------: | ---------: | ----------: | ----------: | -----------------: |
| 5 min    |      6 |                     600 |        558 |          30 |          12 |           30 / 300 |
| 10 min   |     12 |                    1200 |       1116 |          60 |          24 |           60 / 600 |
| 30 min   |     36 |                    3600 |       3348 |         180 |          72 |         180 / 1800 |

Use fixed profiles in [options](../tests/mixed/options.ts). Provision one
unique field and offer per sale in both variants. At 30 minutes this takes
144 creation requests alone. Pace setup below 100 API calls per IP in any
30 s including funding and checks. Preserve the quiet interval before load.
Validate setup timeout, session validity through teardown and a 35 s drain.
Keep setup, login and reconciliation outside business counts.

## 11.3 — Observe and repeat

Advance from 5 to 10 to 30 minutes only after clean checks, matching
counts, complete telemetry, zero drops, interruptions or late completions
and verified balances and ownership. Investigate failures before repeating.
The original design called for both orders. The C/B pair ran on fresh
instances. The reverse pair was deferred at the learner's request.

Extend [sample analysis](../infrastructure/mixed.mjs) separately from the
[300 s comparator](../infrastructure/compare-mixed.mjs). For each aligned
5-minute window report sample counts, successful p50/p95/p99 by operation,
errors, planned and achieved rates, drops, ledger wait and hold, app and
generator CPU and memory, offer count and response bytes. Calculate
percentiles from raw samples. Flag sparse series such as 12 sales per window.
Compare memory minima, medians and peaks across windows and after drain.
Look for repeatable drift within runs and across controls. Shrinking offer
lists, growing histories and garbage collection can affect observations.
A peak alone cannot establish a leak.

## 11.4 — Find a bounded transfer breakpoint

At what offered rate does the ledger stop keeping up? Isolate PERF-007.
The [write study](reports/write-scaling.md) suggests roughly four seconds
of serialized work per transaction. Test 3, 4, 5 then 6 starts per 20 s
(0.15 to 0.30/s) on separate fresh instances for 200 s each. Expect
30, 40, 50 and 60 scheduled transfers respectively. Keep the same initial
funding across levels. Use a constant arrival rate, up to eight preallocated
VUs with isolated pairs, a 30 s request timeout and a bounded drain.
Reconcile each pair against confirmed transfers. Validate VU mapping first.

Compare starts, completions and outstanding work every 40 s. Flag a candidate
when outstanding work grows over two consecutive windows with rising ledger
wait and completed throughput below demand. Stop escalation, drain and repeat
the candidate and preceding level. Check recovery at 0.15/s for 200 s on
the same instance after drain against the low-rate reference. Report time
to clear pending work and whether latency and throughput returned to the
observed reference range. Skip recovery after a safety stop.

Classify dropped starts, generator saturation, 429s and safety stops
separately. A VU cap can censor the result. Report the last sustainable
and first repeatably overloaded rates, or only the tested bound if
inconclusive. Do not extrapolate to whole-application capacity.

## 11.5 — Close the stage

Closed on 2026-12-27. The review at test repository revision 5afef3f
verified local archives for 11 completed runs and one interrupted run.
Each completed run passed all thresholds and checks with zero HTTP failures
and dropped starts. The interrupted run retained raw samples and stop.json.
The linked reports record measurement revisions and environments.

- [Calibration](reports/soak-calibration.md) verified resource limits and
  cleanup after simulated stops. The [soak report](reports/soak.md) records
  stable profile latency during 30 minutes at two operations/s. Memory
  grew in both services. The cause and the effect of run order remain open.
- [Transfer results](reports/breakpoint.md) show low ledger wait at
  0.15 and 0.20/s. Two 0.25/s phases completed all 50 transfers each with
  rising wait. At 0.30/s the backlog grew before two dropped starts and
  a timeout. The generator cap and unknown settlement limit interpretation.
  The exact sustainable rate remains open.
- After draining at 0.25/s, recovery at 0.15/s completed all 30 transfers
  with p95 within 1 ms of the reference. The pause allowed outstanding
  work to clear before recovery began.

Stage 12 will measure variability across comparable runs before setting
regression thresholds. The cloud export and hosted dashboard follow-ups
remain tracked in the [roadmap](ROADMAP.md).
