# Stage 11.1 — Soak calibration

## Conditions

On 2026-12-27 the local tests used b00794d with uncommitted Stage 11.1
changes, Rolnopol 1.128.0 (224c68d), Node 26.14.0, k6 2.4.0, Docker Engine
29.10.2 and Compose 5.8.1. Linux containers on Windows shared 12 CPUs
and 16,700,420,096 bytes. Both the app and generator had a verified quota
of 2 CPUs and 512 MiB each. Each run used a fresh dedicated application,
the internal network, default persistence, the ledger probe and default
API limits. The pinned user token lifetime is 24 hours. Monitoring used
local Prometheus 3.5.1 and Grafana 12.3.1 with two-second targets.
No cloud export. See [commands](../RUNNING.md#soak-calibration).

The [Stage 10 schedule](../MIXED_WORKLOAD.md) gives ten VUs, 600 scheduled
operations over 300 s and 70 support requests per reference. C replaces
the 30 transfers and 12 purchases with separately tagged profile reads.
C ran first. The runner gained stricter telemetry freshness checks and
late-completion rejection before B. C was reanalyzed from archived raw
samples with the updated window calculation. These are calibration runs.

## Results

Both references delivered 670 HTTP requests, 610 iterations, 1348 passing
checks and eight resource series each. No HTTP failures, drops, interrupted
iterations or late business completions occurred. The ledger probe recorded
42 business writes in B with median hold 4010.94 ms. All dedicated containers
and networks were removed. The monitoring stack stayed up.

| Run ID                                  | Peak app MB | Peak k6 MB | Peak app CPU % | Peak k6 CPU % | Artifact bytes |
| --------------------------------------- | ----------: | ---------: | -------------: | ------------: | -------------: |
| soak-mixed-full-c-default-1798362420370 |       69.90 |      32.82 |          14.38 |          4.96 |        4357872 |
| soak-mixed-full-b-default-1798362877049 |       70.97 |      32.81 |          13.61 |          3.76 |        4362367 |

During scheduled traffic each container had 150 memory observations per
run. Maximum observed gaps were 2.01 s or less for memory and 3.00 s or
less for VUs. Keep the caps for the next pilot. No sampled peak approached
the memory guard. Sampling can miss short spikes.

### Successful business latency in milliseconds

| Stream   | Samples per applicable run | C p50 | C p95 | C p99 |   B p50 |   B p95 |   B p99 |
| -------- | -------------------------: | ----: | ----: | ----: | ------: | ------: | ------: |
| Profile  |                        300 |  1.86 |  6.70 | 10.96 |    2.22 |    6.13 |    9.46 |
| Offers   |                        120 |  2.40 |  7.18 |  9.49 |    1.86 |    6.51 |    9.78 |
| Account  |                         90 |  1.74 |  5.84 |  6.26 |    3.48 |    5.69 |    7.72 |
| History  |                         48 |  2.53 | 12.46 | 14.22 |    1.45 |    5.74 |    7.66 |
| Transfer |                         30 |     — |     — |     — | 4013.17 | 6060.31 | 6061.86 |
| Purchase |                         12 |     — |     — |     — | 4546.88 | 5060.37 | 5060.43 |

The raw HTTP 200 percentiles matched the k6 summaries for all streams,
including the two replacement streams omitted from the table. Grafana
data source queries returned four read series in both variants and two
write series only in B for both percentiles. Treat sparse p99 values as
descriptive. One five-minute pair cannot establish drift or a write effect.

## Stop drills

Between C and B, three separate C pilot instances received injected failures
during setup. The local harness simulated zero free bytes, advanced the
runner clock by 700 s or emitted SIGINT inside Node. It checked the reason
in stop.json, nonempty samples.jsonl and zero remaining containers and
networks with the project label. All three passed. Each following instance
started successfully. These drills do not exercise an OS-level kill or
interruption during a financial transaction. Settlement remains unverified
after a guard stop.

| Run ID                             | Stop reason                 |
| ---------------------------------- | --------------------------- |
| soak-mixed-c-default-1798362818556 | Insufficient artifact space |
| soak-mixed-c-default-1798362834414 | Run timeout                 |
| soak-mixed-c-default-1798362850254 | Manual interrupt            |
