import { statfsSync } from 'node:fs';
import { stopReason } from './pressure.mjs';

const reserve = 1024 ** 3;

// Rounded up from the archived five-minute C run including raw samples.
export function checkSpace(directory, seconds = 0) {
  const { bavail, bsize } = statfsSync(directory);
  if (bavail * bsize < reserve + 2 * Math.ceil(seconds / 60) * 1024 ** 2)
    throw new Error('Insufficient artifact space');
}

export function soakStop(samples, now, deadline, lastTelemetry) {
  if (now >= deadline) return 'Run timeout';
  if (now - lastTelemetry >= 30000) return 'Missing telemetry';

  const requests = samples.filter((p) => p.metric === 'http_req_duration');

  if (
    requests.some(
      (p) => p.operation === 'transfer' && Number(p.error_code) === 1050,
    )
  ) {
    const confirmed = samples.filter(
      (p) =>
        p.metric === 'checks' &&
        p.check === 'transfer: amount confirmed' &&
        p.value === 1,
    ).length;
    return `Transfer timeout (k6 1050). Confirmed transfers: ${confirmed}. Settlement unknown. Do not retry the payment.`;
  }
  if (requests.some((p) => p.status === '429')) return 'Unexpected HTTP 429';
  if (requests.some((p) => ['401', '403'].includes(p.status)))
    return 'Authentication rejected';

  const reason = stopReason(samples, now, true);

  if (reason) return reason;
  if (samples.some((p) => p.metric === 'checks' && !p.value))
    return 'Failed workload check';

  return undefined;
}
