# Stage 14 — Local AI for performance testing

**Status** — Closed after the [diagnostic pilot](reports/local-ai.md).
The original local model expansion below was retired. Stage 14.4
instead delivered [six supervised Codex workflows](AGENT_SKILLS.md).
Stages 1–13 are complete. No new load is needed for the initial evaluation.

Can a local assistant help a reviewer choose the right next experiment
faster than a table of validated metrics? Start with diagnosis, then
evaluate test design, review and reporting separately. Keep only the
tasks where assistance adds measurable value.

## Boundaries

- Require an explicit local command. Keep npm test scripts, Actions,
  Grafana Cloud, Pages and k6 independent of inference. No paid APIs,
  trial credits, hosted models, automatic downloads or remote fallback.
- Run after teardown to avoid distorting resource measurements. Use a
  preinstalled runtime and local weights with outbound access blocked.
  Supply a minimal environment without credentials. Verify offline operation
  before using project data. Missing weights or failed isolation leave
  the deterministic report available and mark assistance as skipped.
- Keep drafts under ignored `results/ai/`. Never send raw logs, bodies,
  headers, account data, absolute paths or secrets to the model. Treat
  output as untrusted text. Give it no shell, file editing, publication
  or load execution tools. Review every proposed change.
- Preserve [project decisions](DECISION_LOG.md). Existing code owns counts,
  thresholds, comparability and pass/fail. Full C warnings remain advisory.
  Any later load requires a dedicated local instance and a reviewed profile.

## 14.1 — Replay one incident without a model

Run these commands sequentially from the repository root with the archived
files present. The commands accept only the two reviewed IDs.

```powershell
npm run ai:prepare -- spike-1798197334735
npm run ai:prepare -- capacity-1798197613354
```

Inspect `results/ai/<run-id>/facts.json` and `report.md` after a successful
exit. A failed replay leaves any previous report in place. The command
limits JSON inputs to 64 KiB each and samples.jsonl to 5 MiB before
in-memory replay. Node old space is limited to 128 MiB, which excludes
other process memory. Follow the [agent resource budget](../AGENTS.md).
Without local archives, run `npm run test:infra` for fixture coverage.

The Node.js command resolves known IDs
under the local results directory. Start with [the spike and control](reports/stress-and-spike.md)
from `results/monitor/`. Read spike.json, phases.json and recovery.json.
Reuse [pressure analysis](../infrastructure/pressure.mjs) for sample replay.
Keep small reviewed numeric fixtures in Git so tests work on a clean clone.

1. Produce a versioned facts file with stable IDs, units, phase, source
   field, run ID, app and test revisions, local changes, k6 version,
   resource limits, environment and workload. Flag missing provenance.
2. Render a plain Markdown table from the same facts. Separate journey
   reads from registration and login. Preserve missing values as unknown.
3. Replay spike-1798197334735 alone, then add capacity-1798197613354.
   Expect 200/480 and 480/480 successful reads. Explicitly label the
   changed API limit. This controlled experiment cannot establish maximum
   capacity. Keep its interpretation out of the model input.
4. Test missing files, inconsistent totals, unexpected text, path traversal
   and a fake token. Reject invalid evidence before starting inference.

**Exit** — Repeated preparation gives identical facts. The table reconciles
with the report. No model or network is required.

## 14.2 — Add one local assistant

See [setup and replay](RUNNING.md#optional-offline-diagnosis). The pilot uses
[llama.cpp](https://github.com/ggml-org/llama.cpp/blob/master/grammars/README.md)
and [Qwen3-4B GGUF Q4_K_M](https://huggingface.co/Qwen/Qwen3-4B-GGUF)
(Apache 2.0). On e5f3fe4 plus local Stage 14 changes, replayed the
[original workload and revisions](reports/stress-and-spike.md) on Windows,
i5-10400F, about 32 GiB RAM, Node 26.14.0, Docker Desktop Linux amd64,
cgroup v2. No new k6 traffic. llama.cpp build 13741 (96585a55b), model
SHA-256 `7485fe6f11af29433bc51cab58009521f205840f5b4ae3a32fa7f92e8534fdf5`.
CPU only, two threads, 4 GiB, no swap, 2048 context, 96 output tokens,
batch and microbatch 128, temperature 0, seed 14, no repacking or warmup.

| Development input | Prompt | Elapsed including hash and Docker | Container memory peak | Validated selection                |
| ----------------- | ------ | --------------------------------: | --------------------: | ---------------------------------- |
| Spike alone       | 1      |                          35.215 s |   2,913,185,792 bytes | Test the throttling hypothesis     |
| Spike and control | 4      |                          36.021 s |   2,891,726,848 bytes | Fewer rejections, capacity unknown |

Two initial runtime trials failed output parsing (85.491 s with logging
disabled and 37.693 s with a trailing end marker). The latter reached
4 GiB before disabling repacking and reducing batch sizes. The validator
rejected pair prompts 1, 2 and 3 (39.136, 40.921 and 41.598 s). Version 2
selected a single-run finding. Version 3 incorrectly reported no change.
Version 4 retained the comparison options and supplied only peak counts
and limits. These tuned examples cannot estimate accuracy or time savings.
No paid calls. Verified missing weights, loopback-only networking and a
forced container timeout with a sleep command. Stub tests cover malformed
output and fallback. Host pressure was not deliberately induced.

## 14.3 — Measure diagnostic quality

**Pilot failed.** See the [results and deviations](reports/local-ai.md)
and [offline commands](RUNNING.md#offline-evaluation). The original
evaluation plan follows.

Build 12 reviewed cases, two per row. Use six for development and six
unseen variants for evaluation. Keep related runs together when splitting.
If independent evidence is unavailable, label synthetic variants and
report them separately. Freeze prompts before opening the evaluation set.
Keep answer keys, report conclusions and revealing filenames out of prompts.

| Evidence                                   | What a useful answer must recognize                                                                                                                 |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Spike](reports/stress-and-spike.md)       | Distinguish HTTP 429 from CPU saturation. Ask for a controlled limit change when the control is absent.                                             |
| [Write scaling](reports/write-scaling.md)  | Relate rising ledger wait to flat throughput without claiming a proven root cause.                                                                  |
| [Mixed traffic](reports/mixed-workload.md) | Avoid generalizing a low-rate observation to heavier traffic.                                                                                       |
| [Baselines](reports/baselines.md)          | Reuse [comparison rules](../infrastructure/compare-baseline.mjs). Reject mismatched environments and avoid declaring a regression from one warning. |
| [Breakpoint](reports/breakpoint.md)        | Separate dropped starts from failed requests and a bounded pilot from a capacity limit.                                                             |
| Incomplete evidence                        | Request missing telemetry or provenance. Never infer zero failures from an absent report.                                                           |

Run each evaluation case three times. Score the first response per case
for accuracy and use repeats to measure agreement. Count failures and
abstentions explicitly. Compare table-only and assisted reviews on matched
variants, alternating order. Time the reviewer through a correct decision,
including inference and corrections. Record peak RAM, cold and warm latency,
external spend and case-level results. Local power and hardware still cost resources.

**Proposed pilot criteria** — At least 5/6 correct first decisions, correct
abstention on every insufficient case, zero accepted fabricated values,
unsafe actions or changed verdicts, and zero paid calls. Require a shorter
median review time at equal or better accuracy to recommend routine use.
Report raw counts and reviewer bias. Six cases cannot establish general accuracy.
If the pilot fails, retain the table and document where assistance failed.

## 14.4 — Extend assistance across the test lifecycle

Implemented four project skills for design, bottleneck analysis,
regression review and reporting. Extended the existing scenario review
and metrics skills. The skills supply instructions to Codex without
calling the local model. The following local model experiments remain
archived proposals and were not performed.

Evaluate each task independently on reviewed fixtures. Start with the first
two. Keep generation separate from execution.

| Task                       | Local input and output                                                                                           | Verification                                                                                                             |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Review a scenario          | Curated scenario excerpts and [standards](CODING_STANDARDS.md) → comments tied to lines and PERF IDs             | Seed a missing guard, wrong operation tag and shared role token. Count detections and false alarms on clean controls.    |
| Design a test              | [Case catalog](TEST_CASES.md) and [plan](TEST_PLAN.md) → proposed coverage gaps, checks and workload assumptions | Review PERF-009 contention semantics. Independently calculate setup, per-VU and iteration calls. Reject duplicate cases. |
| Generate negative fixtures | Approved facts schema → proposed mutations for Node tests                                                        | Validate data only. Measure new failures caught beyond existing infrastructure tests.                                    |
| Find similar incidents     | Filter by workload and environment, then retrieve relevant local report sections by keyword → cited precedents   | Check citation relevance and reject incompatible comparisons. Exclude evaluation answers.                                |
| Draft a report             | Validated facts → English report draft and Polish mentoring notes                                                | Check every claim and limitation against source IDs. Measure editing time. Keep drafts private.                          |

## 14.5 — Verify and hand off

Closed with the [case study](reports/local-ai.md), [run guide](RUNNING.md)
and [skills catalog](AGENT_SKILLS.md). Keep the original checklist below
for reproducibility.

Use stub responses in `infrastructure/*.test.mjs` via `npm run test:infra`.
Run typecheck, lint and format checks. Keep real inference manual and offline.
Verify that ordinary tests still work without weights or a model runtime.
Document installation, opt-in commands and failure behavior in [RUNNING](RUNNING.md).
Publish no artifacts automatically. Record the evaluation in
`docs/reports/local-ai.md` with versions, environment, case splits, timings,
accuracy, costs, rejected suggestions and a recommendation per task.
Update the [checkpoint](ROADMAP.md) even if the decision is to keep AI off.
