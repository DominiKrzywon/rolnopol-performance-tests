# Project decisions

## Keep full C latency warnings advisory

Use the [reviewed limits](reports/baselines.md#threshold-decision) only
for matching local evidence. Require deterministic infrastructure tests in
CI. A warning calls for investigation. Review the reference, rule and new
holdouts together before changing any limit.

## Compare the application filesystem alongside the pinned workload

The local full C series used cached build layers, yet consecutive builds
changed the Docker image index, config and platform manifest IDs. The
application runs from a pinned Git archive with a versioned Dockerfile,
Compose command and ledger probe. Keep the original IDs in evidence and
compare the platform and ordered root filesystem layer digests together
with these controlled inputs. Keep exact identities for k6 and monitoring.
Reject mixed evidence formats, reordered layers and different platforms.
Matching layers alone cannot prove identical runtime configuration.

## Calculate spread across independent runs

Use one full-window HTTP 200 p95 per endpoint per run. Report unscaled MAD
in milliseconds and relative MAD as a percentage of the median, undefined
when the median is zero. Keep slow valid runs and use a separate set of
observations for validation. A descriptive baseline does not approve an SLO
or a regression threshold.

## Keep k6 lifecycle exports local to each entry point

Each entry script exports its own `setup()` when it needs prepared data.
k6 invokes it once for that script and supplies the returned data to its
VUs. Keep the choice of accounts, funding and inventory visible there.
Share reusable actions and checks in journeys. Store authenticated sessions
in VU-local variables.

## Measure contention for a single offer

PERF-009 coordinates two authenticated buyers from one VU. A single
`http.batch` call dispatches both requests and returns both responses
before the final reads. This is an exception to the one-request API helper
convention. It lets the test correlate each response with its buyer and
bound client-side overlap. Accept 404 only on this batch and require one
successful sale, one unavailable offer, matching balances and ownership.
Use separate offers in PERF-008 to measure throughput.

## Keep assertions in tests and export HTTP functions from API modules

**Accepted.** Each entry point selects its journey. Shared steps and their assertions live together in `tests/journeys/browsing.ts` so suites can reuse login and reads without importing another entry point. Suite-specific steps stay in the entry point.
Keep the request and its `check(...)` call together in the corresponding
`group` block, including registration checks in `setup()`. The reader should
see the expected HTTP status and business outcome in one place.

Export request functions from `tests/api/<domain>.api.ts` and import them in the
test. Each function sends one request and returns the raw k6 response. The
module owns the URL, method, headers, payload encoding, timeout and operation
tag. Keep expected values, success decisions and assertions in the test.

Shared functions may prepare account data or safely parse a response. The
test decides how to validate the result and when to skip a dependent request.
Keep workload settings and aggregate thresholds in the relevant suite options file.

## Native k6 groups and checks

**Accepted.** Use `group` for a named operation and default to two predicates per request, one for HTTP status and one for the business result. Add another check only when it detects a distinct failure relevant to the workload. Detailed schema checks belong in the functional suite. Native k6 emits a result for each predicate and requires no external assertion bundle. Keep latency criteria in thresholds.

```ts
check(response, {
  'profile: status is 200': (r) => r.status === 200,
  'profile: email is correct': (r) =>
    jsonField(r, 'data.email') === account.email,
});
```
