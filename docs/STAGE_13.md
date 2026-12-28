# Stage 13 — Performance engineering portfolio

**Status** — Complete. [Open the published portfolio](https://dominikrzywon.github.io/rolnopol-performance-tests/).

A reviewer should be able to open GitHub Pages without Docker, understand
why reads failed during the spike, inspect the evidence and find the
instructions for repeating the experiment. Keep the walkthrough in English.

## 13.1 — Verify the evidence

Use the [Stage 8 report](reports/stress-and-spike.md) as the primary
case study. Compare spike-1798197334735 and capacity-1798197613354 under
`results/monitor/`. Check each spike.json, phases.json and recovery.json
against the report. Resolve discrepancies against samples.jsonl and the
[measurement rules](TEST_PLAN.md#bounded-stress-and-spike) before publishing.

| 60-second peak at 8 VUs                | Default limit | Raised limit |
| -------------------------------------- | ------------: | -----------: |
| Requests per IP per 30 seconds allowed |           100 |          300 |
| Attempted reads                        |           480 |          480 |
| HTTP 200                               |           200 |          480 |
| HTTP 429                               |           280 |            0 |
| Accepted reads/s                       |          3.33 |         8.00 |

Keep the full-run totals (282 iterations, 862 requests including authentication
per run) separate from the peak. Preserve the reported environment, date,
Rolnopol 1.128.0 (224c68d), tests bdadd71 **with local Stage 8 changes**
and k6 2.4.0. Link the original report for all conditions.

**Done when** every displayed value has a source, scope and unit. Check
that the status counts reconcile and the rates follow from the window.
Use a small reviewed set of aggregate values that can be tested offline.
Keep raw samples, credentials, setup data and local paths out of the site.

## 13.2 — Write the diagnostic walkthrough

Lead with “Why did 280 reads fail during a one-minute spike?” Explain
the competing hypotheses of rate limiting and resource saturation.
Show the workload, HTTP status breakdown, sampled app and generator
resources, the single configuration change and the recovery observations.
Explain why fast 429 responses can distort an overall latency percentile.

Show that the per-IP limiter constrained this single-generator journey.
Eight successful reads/s is an observed point. Maximum capacity and a
latency improvement remain unproven. Explain the single pair, shared IP,
closed workload and sampling limitations. Distinguish the first qualifying
recovery window from sustained recovery.

Link [write scaling](reports/write-scaling.md), [history volume](reports/stateful-workflows.md)
and [baseline methodology](reports/baselines.md) as further reading.
Add a short reproduction path using the [run guide](RUNNING.md), isolated
monitoring, sequential spike and capacity profiles, output locations
and cleanup. Separate historical observations from expectations for a new run.

**Done when** a reader can explain the diagnosis, identify the control
and find the original evidence and local commands from the case study.

## 13.3 — Extend the existing Pages index

Use [preview.html](../infrastructure/preview.html) with the existing
static generator. Put the finding and a link to the report archive at
the top. Follow with the case study, reproduction steps and further reading.

- Draw the request and telemetry paths between k6, Rolnopol, Docker
  statistics, Prometheus and Grafana. Verify arrows against Compose.
- Show the 2 → 8 → 2 VU schedule and compare accepted and rejected reads
  on the same 480-read scale. Include text labels and a data table.
- Keep the searchable or filterable run archive separate from local
  findings. Label the hosted browsing reports as independent runs.
  Preserve existing filters, metadata and stable report URLs.

**Done when** the index works at mobile and desktop widths with keyboard
navigation, readable labels and accessible alternatives to charts. Prefer
inline HTML and SVG so the existing site archive includes the visuals.

## 13.4 — Rebuild without generating load

Separate index rendering from ingesting a new run in
[preview.mjs](../infrastructure/preview.mjs). Reuse it for local preview,
[manual load](../.github/workflows/load.yml) and
[redeploy](../.github/workflows/redeploy.yml). Redeploy currently archives
the stored index verbatim. Build from the reviewed main template and
retained run metadata in a staging directory. Keep report history intact.

Preserve [publication checks](../infrastructure/pages.mjs). Never feed a
failed spike into the successful browsing report pipeline. Test empty,
single and multiple run histories, repeated builds, invalid metadata,
escaped content and unchanged report files. Use synthetic fixtures in CI.

**Done when** both deployment paths render the same index for identical
inputs. Rebuilding requires no new load, cloud credentials or raw archives.

## 13.5 — Verify and publish

1. Run typecheck, lint, format checks and `node --test infrastructure/*.test.mjs`.
   Inspect staged files and compare retained report paths and contents.
2. Preview under the repository path. Check navigation, filters, charts,
   source links and both historical reports. Test a narrow viewport.
3. Link the walkthrough from the [README](../README.md). After approval
   to publish, deploy from main and verify the live index and both existing
   report URLs. Record the deployment revision, URL and checks in the roadmap.
4. If publication fails, redeploy the last verified static archive.
   Record the hosted check after confirming the public URLs.

**Stage complete when** the public walkthrough and historical reports are
verified, the evidence is traceable and the reproduction guide is usable.
Record progress after each step in the [roadmap](ROADMAP.md). Cloud export
diagnostics, new baselines, heavy reruns and Stage 14 are outside this scope.

## Verification record

- **13.1** Recomputed the phases and recovery windows from both original
  sample files with the pressure analyzer. Reconciled the nested checks
  with the summaries. The default profile recorded 560 failed checks for
  280 rejections. Neither profile failed a configured threshold. The
  pressure thresholds cover login and baseline correctness, so they allow
  peak rejections. Resource maxima come from the Stage 8 report.
- **13.2** Added the English walkthrough, control, status breakdown,
  latency caveat, recovery windows and limits to the index. The observed
  first qualifying windows began at +12 s and +0 s. Respectively 27 and
  91 of 91 windows qualified.
- **13.3** Added a per-read comparison, workload schedule, telemetry paths,
  reproduction commands, source links and a separate report archive.
- **13.4** Both publication paths use [buildIndex](../infrastructure/portfolio.mjs).
  The [offline tests](../infrastructure/portfolio.test.mjs) cover retained
  files, ordering, repeatability, rejected metadata, escaping and peak math.
- **13.5** Previewed history dc51b6c under the repository path in Chrome
  at 320, 375, 768, 900 and 1280 pixels. Checked the keyboard filter,
  internal anchors, 960 chart marks and both interactive reports. No
  additional load was generated for the case study. See the
  [preview and recovery instructions](RUNNING.md#github-pages-reports).

### Published on 2026-12-28

[Deployment 52380011468](https://github.com/DominiKrzywon/rolnopol-performance-tests/actions/runs/52380011468)
published e8c0e2a from main using retained history dc51b6c. The public
index and both reports returned HTTP 200. Chrome rendered the live page at
all five widths and opened both k6 dashboards. The downloaded HTML for
[attempt 1](https://dominikrzywon.github.io/rolnopol-performance-tests/runs/51767111775-1/report.html)
and [attempt 3](https://dominikrzywon.github.io/rolnopol-performance-tests/runs/51767111775-3/report.html)
matched the original Git blobs byte for byte. The deployment did not
require a new load run. TypeScript, ESLint, Prettier and all 35 Node
tests passed locally.
