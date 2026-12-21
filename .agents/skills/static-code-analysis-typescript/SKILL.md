---
name: static-code-analysis-typescript
description: Diagnose TypeScript, ESLint, Prettier or k6 module resolution failures.
---

# static code analysis typescript

Follow [project guidance](../../../AGENTS.md) and the [test plan](../../../docs/TEST_PLAN.md).

Run the failing command from the project root. For missing types, check node_modules, package-lock.json and tsconfig includes. For imports, check relative extensions and container visibility. Verify with npm run typecheck, npm run lint and npm run format:check. Confirm runtime fixes in the affected container.
