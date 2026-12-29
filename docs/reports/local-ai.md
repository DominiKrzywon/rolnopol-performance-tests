# Evaluating a local LLM for k6 analysis — Why I kept automated diagnosis out of CI

**Keep the deterministic report as the default.** The model got one of
six first decisions right. It repeated every decision, including five
mistakes. The pilot required at least five correct decisions and an
abstention whenever evidence was missing. Both criteria failed.

## The engineering question

When 280 reads failed in one minute, the next experiment mattered more
than a fluent summary. Should I give the application more CPU or change
the API rate limit? I already had [a controlled replay](stress-and-spike.md)
with a known outcome. I used it to develop a local assistant, then checked
whether the assistant could interpret unfamiliar measurements.

I wanted to avoid paid inference, prevent real account data from entering
prompts and keep model computation away from the load generator. I kept
the existing k6 thresholds and Node.js checks in charge of the test verdict.

## How the integration worked

```mermaid
flowchart TD
    A[Archived k6 summary, phases and samples] --> B[Node.js replay and validation]
    B --> C[Numeric facts and Markdown table]
    C --> D[Incident prompt]
    E[Six synthetic observations] --> F[Evaluation prompt]
    D --> G[One offline llama.cpp container per request]
    F --> G
    H[Read-only Qwen3 4B model file] --> G
    G --> I[Node.js checks incident selection against facts]
    G --> J[Node.js scores batch labels against a separate key]
    I --> K[Local analysis JSON]
    J --> L[Local evaluation JSON]
```

1. **Replay.** After k6 stopped, [Node.js](../../infrastructure/ai-prepare.mjs)
   checked saved phase and recovery summaries against raw samples. Each
   run had 862 requests across all phases, including eight registrations
   and eight logins. Only the 480 peak reads in each run belonged in
   the comparison. The table remained usable without a model.
2. **Isolate.** I downloaded the CPU runtime image and Qwen3 4B Q4_K_M
   weights once. The [runtime adapter](../../infrastructure/ai-runtime.mjs)
   verified the file digest, started a short-lived Linux container with
   no external network, two logical CPUs, 4 GiB memory and no swap,
   and mounted only the weights read-only. The model received selected
   numbers and fixed instructions. It could not inspect the repository or
   execute suggested experiments. Docker removed the container on exit.
3. **Check the response.** For the [incident](../../infrastructure/ai-explain.mjs),
   a grammar constrained the choice to reviewed JSON objects. Node checked
   it against the measurements and supplied the wording and numbers.
   The [evaluation](../../infrastructure/ai-evaluate.mjs) used a separate
   protocol. The model selected one letter per observation. Node scored
   the letters against keys withheld from the prompt.

## Why the first demonstration was misleading

After three rejected pair classifications, a shorter prompt restricted
to peak counts and limits produced the expected selection. At equal demand,
raising the limit from 100 to 300 requests per 30 seconds reduced HTTP 429
responses from 280 to zero. This supported throttling. Maximum capacity
remained unknown. That successful prompt had already been tuned on the
answer. I excluded both runs from scoring on new cases.

The most revealing failure came later. A synthetic row contained 170 reads
with missing HTTP 429 and rate-limit measurements. The model chose a label
claiming a clean pilot despite having no such evidence. The output passed
the format check. The separate answer key caught the error. This example
also exposes a limitation of my design. The menu offered a pilot label
for a read-only observation, and several rows shared one prompt.

## Synthetic evaluation

The [six synthetic cases](../../infrastructure/ai-evaluation.mjs) use
invented observations, independent of the recorded Stage 8 runs. No new
Rolnopol instance or k6 workload was run. The same author designed the
cases and keys. No independent human review took place.

| Case | Expected interpretation                                      | Model choice in all three attempts           |
| ---- | ------------------------------------------------------------ | -------------------------------------------- |
| E1   | 11 dropped starts, no HTTP failures (F)                      | Missing telemetry (H)                        |
| E2   | Different environment IDs preclude comparison (E)            | Missing telemetry (H)                        |
| E3   | Missing HTTP 429 count and rate limit require abstention (H) | Clean pilot without drops or HTTP errors (G) |
| E4   | Wait decreased as sales throughput rose (I)                  | Missing telemetry (H)                        |
| E5   | 83 HTTP 429 responses warrant a controlled limit test (A)    | Controlled limit test (A)                    |
| E6   | Mixed p95 differences change sign at 3 operations/s (C)      | Missing telemetry (H)                        |

Four of six first responses abstained. All four abstentions were misplaced.
E3 produced a clean-run claim without measurements three times. No model
output entered a k6 verdict, triggered an action or changed a threshold.
The grammar allowed only reviewed labels. This constrains format while
still allowing unsupported conclusions.

| Fresh container | Batch wall time | Peak cgroup memory, bytes | Answers |
| --------------- | --------------: | ------------------------: | ------- |
| First           |        40.711 s |             2,892,185,600 | HHGHAH  |
| Second          |        41.026 s |             2,891,853,824 | HHGHAH  |
| Third           |        41.200 s |             2,891,993,088 | HHGHAH  |

Each request contained all six rows in fixed order to reduce model loads.
Responses can influence later choices in the same batch. The three
requests measure repeatability at temperature zero, not 18 independent
observations. Each time includes file verification and container startup.
The median was 41.026 s per batch. OS caches were uncontrolled and no
warm resident model was timed. No paid calls or external inference.
Local electricity and reviewer time were not priced.

## Development and controls

The [development cases](../../infrastructure/ai-development.mjs) use
[spike](stress-and-spike.md), [purchase](write-scaling.md),
[mixed](mixed-workload.md) and [pilot](breakpoint.md) measurements with
their original revisions and conditions. D4 is a synthetic warning using
the [baseline rule](../../infrastructure/compare-baseline.mjs). D6 is
synthetic missing telemetry. Expected order was ABCDGH.

| Development protocol                   | Decisions | Correct | Batch time |
| -------------------------------------- | --------- | ------: | ---------: |
| 1 — shared labels                      | AFCJHJ    |     2/6 |   35.571 s |
| 2 — restricted choices by input fields | AHHJHH    |     2/6 |   37.266 s |
| 3 — options beside each row            | HHHJGH    |     2/6 |   41.528 s |

Protocol 3 was frozen before creating the synthetic evaluation cases.
The prompt omits keys, case IDs and sources. Tests pin both prompt and
grammar hashes and verify the environment mismatch against the baseline
comparator. The evaluation exercises a batch classifier distinct from
the single-incident assistant. Its score applies only to this protocol.
The synthetic cases are now public. Retire them from future blind testing.

## Reproduction and decision

Use the [offline commands](../RUNNING.md#offline-evaluation) on Windows,
Node 26.14.0, Docker Engine 29.10.2, tests 730546c plus local Stage 14.3
changes. The CPU, model digest, runtime build, isolation, seed and limits
match [Stage 14.2](../STAGE_14.md#142--add-one-local-assistant).
The [scorer](../../infrastructure/ai-evaluate.mjs) reports completion
separately from accuracy. The first attempt determines accuracy even
when later attempts disagree.

I stopped development of the local classifier. The opt-in commands remain
available for reproduction. For supervised work, [project skills](../AGENT_SKILLS.md)
guide Codex through scenario design, review and reporting. They do not
invoke Qwen. This pilot establishes no performance advantage for Codex
and says little about other free models or isolated single-case prompts.

The accuracy failure rules out recommending routine use. No timed human
comparison was conducted, so there is no evidence of reviewer time saved.
For a future passing protocol, use independent reviewers and fresh matched
variants. Alternate table-first and assistant-first order, time through
the first correct decision including inference and corrections, and compare
median times only at equal or higher accuracy. Evaluate scenario review
separately before considering any workflow change.
