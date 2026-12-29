# Project skills

Use the skill name with a dollar sign in Codex, for example `$teach`.
Read [AGENTS.md](../AGENTS.md) for the shared mentoring conventions.

## Performance engineering with Codex

These are repository instructions under `.agents/skills/`. They use the
current Codex session. They need no local Qwen model, Docker service,
extra API key or automatic CI job. Normal Codex usage limits still apply.
Use saved evidence for analysis and keep missing measurements explicit.

| Example request in Codex                                                                    | Scope                                                                             |
| ------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `$performance-test-designer Design a control for PERF-009 and predict request counts.`      | [Experiment design](../.agents/skills/performance-test-designer/SKILL.md)         |
| `$code-review Review PERF-009 for unsafe writes after a failed check.`                      | [Scenario review](../.agents/skills/code-review/SKILL.md)                         |
| `$analyzing-quality-metrics Reconcile the Stage 8 peak reads with the total request count.` | [Run analysis](../.agents/skills/analyzing-quality-metrics/SKILL.md)              |
| `$performance-bottleneck-analysis Explain the spike using the archived control.`            | [Bottleneck analysis](../.agents/skills/performance-bottleneck-analysis/SKILL.md) |
| `$performance-regression-review Assess the Stage 12 offers warning.`                        | [Regression review](../.agents/skills/performance-regression-review/SKILL.md)     |
| `$performance-report-generator Draft an English case study from the Stage 11 pilot.`        | [Reporting](../.agents/skills/performance-report-generator/SKILL.md)              |

## Other workflows and existing skills

| Skill                                                                                         | When to use it                                                                      |
| --------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| [rolnopol-k6](../.agents/skills/rolnopol-k6/SKILL.md)                                         | Create or extend k6 journeys.                                                       |
| [teach](../.agents/skills/teach/SKILL.md)                                                     | Teach a k6 concept or guide a Rolnopol learner exercise in Polish.                  |
| [code-review](../.agents/skills/code-review/SKILL.md)                                         | Review one k6 exercise or a focused scenario diff in Rolnopol.                      |
| [code-review-advanced](../.agents/skills/code-review-advanced/SKILL.md)                       | Review cross-cutting changes to k6 sessions, Compose, reports or multiple journeys. |
| [challenging-assumptions](../.agents/skills/challenging-assumptions/SKILL.md)                 | Examine a proposed k6 workload, threshold or bottleneck hypothesis.                 |
| [refining-implementation](../.agents/skills/refining-implementation/SKILL.md)                 | Simplify an existing k6 scenario while preserving its measured behavior.            |
| [static-code-analysis-typescript](../.agents/skills/static-code-analysis-typescript/SKILL.md) | Diagnose TypeScript, ESLint, Prettier or k6 module resolution failures.             |
| [tech-debt-analysis](../.agents/skills/tech-debt-analysis/SKILL.md)                           | Prioritize technical debt in the Rolnopol performance framework.                    |
| [analyzing-quality-metrics](../.agents/skills/analyzing-quality-metrics/SKILL.md)             | Interpret k6 JSON summaries, failures and differences between Rolnopol runs.        |
