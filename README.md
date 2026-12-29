# Rolnopol Performance Tests

I use **k6 and TypeScript** to investigate what limits the Rolnopol REST API.
Each run starts a fresh, pinned application in Docker Compose. Prometheus and
Grafana track the app and load generator separately.

[Why did 280 reads fail in one minute?](https://dominikrzywon.github.io/rolnopol-performance-tests/) · [Interactive k6 reports](https://dominikrzywon.github.io/rolnopol-performance-tests/#reports) · [Test cases](docs/TEST_CASES.md) · [Run guide](docs/RUNNING.md) · [CI workflow](.github/workflows/ci.yml)

## Findings from local experiments

**[Why I kept automated AI diagnosis out of CI](docs/reports/local-ai.md)** — A local model repeated all six decisions across three attempts. Only one was correct. The case study follows the data from k6 to Docker and shows where the assistant failed. See also the [Codex workflows](docs/AGENT_SKILLS.md).

| Question                                                                         | Observation                                                                                                                                            |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [Why did reads fail during a spike?](docs/reports/stress-and-spike.md)           | At eight virtual users, 200 of 480 reads succeeded. Raising only the API rate limit brought that to 480 of 480.                                        |
| [Did more buyers increase sales throughput?](docs/reports/write-scaling.md)      | With default persistence, doubling buyers from two to four raised median ledger wait from 3.04 to 11.11 seconds. Throughput stayed near 0.248 sales/s. |
| [Does transaction history affect transfers?](docs/reports/stateful-workflows.md) | With immediate writes and one user, median transfer time rose from about 4 to 44 ms as initial history grew from 10 to 5,000 entries.                  |

Each report includes the workload, revisions, environment and limitations.
Across [nine mixed workload runs](docs/reports/mixed-workload.md), a 7% share of writes showed no consistent increase in read p95 at two operations per second.

## Run a smoke test

Use Node.js 26, npm, Git and Docker Compose with Linux containers.
From the test repository, run these commands in PowerShell. Skip the clone if you
already have [Rolnopol](https://github.com/jaktestowac/rolnopol) at the default path,
or set `ROLNOPOL_REPO` to the absolute path of your existing clone.

```powershell
git clone https://github.com/jaktestowac/rolnopol.git ../rolnopol-app/rolnopol
npm ci
npm run test:smoke
```

Expect five successful health requests and ten passing checks. Open
`results/smoke/report.html` or inspect `results/smoke/summary.json`.
Run one test at a time, only against dedicated local or CI instances.

[GitHub Actions](docs/RUNNING.md#github-actions) runs TypeScript, ESLint and
Prettier before the health and authenticated session tests. See the
[test plan](docs/TEST_PLAN.md) for workload assumptions and verification rules.

## Local monitoring

![Grafana showing browsing throughput, read latency and HTTP counts by operation](docs/images/grafana.png)

[Run the dashboards](docs/RUNNING.md#local-monitoring) · [Review design decisions](docs/DECISION_LOG.md) · [Roadmap](docs/ROADMAP.md)
