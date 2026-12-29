# Coding standards

## Scenario ownership

Keep each HTTP action and its expected outcome together in a named `group` block in
the suite entry point or its shared journey in `tests/journeys/`. Preserve the PERF ID and describe the user action in English.
Use native `check` inside the test for the expected HTTP status and one business outcome. Use `jsonField` for safe selectors. Keep registration checks in `setup()`. Guard dependent requests explicitly because failed checks allow execution to continue. Use stable labels. Compare identities and secrets through boolean predicates to
keep values out of report names. Avoid logging credentials, tokens and raw bodies.

## Spacing and control flow

Keep related declarations together. Separate a request and its parsed fields
from optional measurements, checks and dependent actions with a blank line.
Leave a blank line between VU-local state and the exported iteration function.
Use an early return when a prerequisite fails. Choose between mutually
exclusive actions once. Keep independent reads in order even when the first
check fails, then guard any write that depends on both results.

For Node tests, keep related inputs together, separate the action from
the assertions and start a new paragraph for each independent case.
Keep short input changes beside the assertion they explain. Name test
files after the module they cover when practical.

## HTTP and data

Export functions from `tests/api/<domain>.api.ts`. Each sends one request and
returns the raw k6 response. Reuse `baseUrl` and `bearerParams` from `config.ts`.
For example, `getProfile(token)` sets the operation tag to `profile`. The test decides
whether the returned profile belongs to its VU. Keep credentials and session
state local to the isolated run. Build account data in `tests/support/accounts.ts`.

Use relative imports with explicit extensions. Compose mounts the tests tree. Node-only dependencies belong in infrastructure scripts.

## Workload and review

Keep executors, thresholds and concurrency in the relevant suite options file.
Derive exact counts from workload constants only for deterministic workloads.
Keep pauses visible in the journey. When changing a scenario, update the
[case catalog](TEST_CASES.md) and follow the [verification plan](TEST_PLAN.md).
See the [decision log](DECISION_LOG.md) for the reasoning.
