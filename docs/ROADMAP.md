# Rolnopol performance engineering roadmap

**Resume at Stage 3 — finish the smoke suite.** The next task is to restore PERF-001 and verify both entry points. Work through one stage per conversation unless the learner chooses a different scope.

## Start a session

1. Read [AGENTS.md](../AGENTS.md), this checkpoint and the relevant [decisions](DECISION_LOG.md). Check `git status -sb` and the current files before relying on the snapshot below.
2. Explain the goal and expected measurements in Polish. Agree which code the learner wants to write. Give hints and review their attempt. Keep project files in English.
3. Use the [case catalog](TEST_CASES.md) for scenario IDs, [test plan](TEST_PLAN.md) for verification, [coding standards](CODING_STANDARDS.md) for structure and [skills catalog](AGENT_SKILLS.md) for task-specific guidance.

## Current checkpoint

- Stages 0–1 complete. Application audit, TypeScript, k6, ESLint, Prettier and Docker tooling are in place. The project is independent of the Playwright suite.
- Stage 2 needs a regression fix. The current health script calls `group` at module scope. Type checking alone misses the k6 lifecycle error.
- Stage 3 is in progress. PERF-002 through PERF-005 cover login, profile, marketplace and financial account. The last local session run completed 20 iterations, 68 requests and 136 successful checks. All 20 financial reads passed the count threshold. The snapshot includes local changes on top of `a6a6a65`.
- Stage 4 is partly implemented. The runner builds Rolnopol 1.128.0 from `224c68d` using Git archive, waits for readiness and tears down the internal Compose network. See [setup instructions](../README.md).

### Finish Stage 3

- [ ] Restore `export default function` around the group in `tests/smoke/healthcheck.test.ts`. Re-export `healthOptions as options`, restore the documented one-second pause and export `handleSummary` using `jsonSummary('summary', data)`.
- [ ] Run the commands below from the repository root with Docker Desktop running. Run the suites sequentially. Check exit codes, report timestamps, counters and every threshold.
- [ ] Verify PERF-001 with one VU, five requests, ten successful checks and a fresh `results/smoke/summary.json`.
- [ ] Verify browsing with four VUs and five iterations each. Four registrations plus four logins plus 20 reads each of profile, offers and financial account give 68 HTTP requests and 136 checks. Inspect `results/smoke/session.json` and both HTML reports.
- [ ] Update README, TEST_PLAN and TEST_CASES to include the financial read and replace the old 48-request / 96-check totals. Mark PERF-005 complete after verification.
- [ ] Check that the new financial API file and project editor settings are included when preparing the next commit.

```powershell
npm run typecheck
npm run lint
npm run format:check
npm run test:smoke
npm run test:session
```

## Next stages

| Stage                         | Learning goal and work                                                                                                                                     | Completion evidence                                                                               |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| 4. Reproducible environment   | Verify clean startup, data reset, failure cleanup and repeatability. Document rate limits, JSON persistence and resource settings.                         | Two isolated runs with matching counts and a verified cleanup path.                               |
| 5. Average load               | Model user journeys, pacing and think time. Compare closed VU and open arrival-rate executors. Include PERF-006 transaction history as a learner exercise. | A workload model with predicted and achieved rates, dropped iterations and explained differences. |
| 6. Monitoring                 | Connect k6 to Prometheus and provision Grafana dashboards. Track endpoint latency, throughput, errors, VUs and application and generator resources.        | Recreate dashboards from Git and correlate one run with CPU, memory and network usage.            |
| 7. GitHub Actions             | Automate quality checks and isolated smoke runs. Add bounded manual profiles, timeouts, cleanup, HTML/JSON artifacts and job summaries.                    | A passing run and a deliberate threshold failure that propagates to CI.                           |
| 8. Stress and spike           | Increase load gradually and abruptly. Measure recovery and distinguish HTTP 429 responses from resource saturation.                                        | Compare observed limits, recovery time and generator headroom.                                    |
| 9. Stateful workflows         | Prepare isolated buyers, sellers and transfer pairs. Model writes, data growth, token lifetime and cleanup.                                                | Repeatable purchase and transfer flows with verified business outcomes.                           |
| 10. Mixed workload            | Combine reads and writes with documented traffic assumptions.                                                                                              | Compare planned and achieved operation shares and request rates.                                  |
| 11. Soak and breakpoint       | Define resource budgets, stop conditions and longer observations.                                                                                          | Evidence of stability or degradation, with safe termination and cleanup.                          |
| 12. Baselines and regressions | Repeat comparable runs, measure variance and assess hosted versus dedicated runners.                                                                       | Versioned run metadata, comparison rules and reviewed latency thresholds.                         |
| 13. Portfolio                 | Publish selected verified results, diagrams and a diagnostic case study. Evaluate GitHub Pages.                                                            | Reproducible English walkthrough with measured evidence and limitations.                          |
| 14. Optional AI               | Evaluate assisted interpretation against deterministic metrics and known cases.                                                                            | Document accuracy, costs and an opt-in workflow. Paid features stay disabled by default.          |

## Operating rules and handoff

- Generate load only against dedicated local or CI instances. Keep heavy experiments manual and bounded. Use the committed app snapshot to isolate the learner's E2E data.
- Keep native k6 groups and checks in tests. Export raw HTTP functions from domain modules. Default to status plus one business outcome. Derive deterministic counts from workload constants.
- Treat smoke runs as correctness evidence. Record actual measurements with app and test revisions, environment and workload. Preserve reports before rerunning when comparisons matter.
- At the end of each stage, update the resume line and checkpoint. Record completed IDs, verification results, open issues and the next concrete exercise. Keep the detailed history in Git. Summarize what changed, how to run it and what the learner practiced.
