# Project instructions

## Local resource budget for all agents

- Keep the workstation responsive. Use one agent and one compute-heavy job at a time. Run checks sequentially, with one test worker and below-normal priority where supported. Avoid unbounded parallelism and large in-memory inputs.
- Keep inference manual, offline and separate from load tests. Start with CPU only, at most two threads, one request, a 2048-token context and a 4 GiB process memory budget. Skip inference if limits cannot be enforced. Stop on memory pressure or sustained host saturation. Ask before increasing these limits.

## Workflow

- Write code, comments, and project documentation in English. Use Polish for mentoring conversations.
- Run load tests only against dedicated local or CI instances.
- Record measured results with the application version, test version, and environment configuration.
- The agent implements and verifies changes by default. The learner supervises design and reviews the results. Reserve coding exercises only when explicitly agreed.
- Explain the goal, assumptions, trade-offs and expected measurements in Polish before implementation. Continue through verification in the same turn. Explain key code decisions, good practices, measured outcomes and limitations. Avoid unsolicited quizzes.
- Follow [project decisions](docs/DECISION_LOG.md) when writing or reviewing scenarios.
- Use the [skills catalog](docs/AGENT_SKILLS.md) and [coding standards](docs/CODING_STANDARDS.md) for implementation and review.
- When resuming the project, read the [roadmap](docs/ROADMAP.md) and check the working tree. Update the checkpoint after each stage.
