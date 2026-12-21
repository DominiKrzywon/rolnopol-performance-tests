---
name: rolnopol-k6
description: Create or extend Rolnopol k6 TypeScript tests, authenticated journeys and workload thresholds.
---

# Write readable Rolnopol tests

Read AGENTS.md, README.md and docs/DECISION_LOG.md and docs/CODING_STANDARDS.md. Discuss the journey, success criteria and load
with the learner in Polish. Write project files in English. Leave agreed
exercises for the learner. Preserve existing behavior during refactors.

## Plan the request counts

Distinguish setup, once-per-VU and per-iteration calls. For example, 4 VUs
and 5 rounds in session.test.ts mean 4 registrations, 4 logins and 20 reads
of each resource. Derive thresholds from workload constants. Use exact counts
only for deterministic workloads.

## Place each change

1. Read tests/smoke/healthcheck.test.ts for a single request or
   tests/smoke/session.test.ts for authenticated flows. Keep setup, login
   frequency, guards, named checks and pacing visible in the entry point.
   Keep tokens local to each VU. Preserve PERF identifiers.
2. Export k6 options from the suite's options.ts. Match operation tags to
   thresholds. Keep redirect policy, failure criteria and timing explicit.
3. Reuse tests/api/<domain>.api.ts for URLs, headers, tags, timeouts and encoding.
   Keep account data preparation in accounts.ts. Use relative .ts imports within
   tests because Compose mounts only that tree for scripts.
4. Import exported request functions into \*.test.ts. Use native `group` and `check` in
   each test block, including setup assertions. Default to status and one business outcome. Treat
   malformed JSON as a failed check. Skip dependent requests when required
   data is missing. Never log credentials or tokens.
5. Reuse summary.ts. For new entry points, wire the npm script and runner,
   choose distinct JSON and dashboard paths and document expected counts.
   Avoid generic scenario engines and wrappers that only forward arguments.

## Verify

Run npm run typecheck, npm run lint and npm run format:check. Run affected
scripts sequentially only on dedicated local or CI instances. Inspect JSON
counts and thresholds. Record application and test revisions, local changes,
k6 version, environment and workload alongside measured results. Report
skipped checks and blockers explicitly.
