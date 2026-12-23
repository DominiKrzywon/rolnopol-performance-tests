import process from 'node:process';
import { setTimeout as delay } from 'node:timers/promises';
/* global fetch, AbortSignal */

export function validateCloud() {
  const {
    GRAFANA_METRICS_URL: url,
    GRAFANA_METRICS_USER: user,
    GRAFANA_METRICS_TOKEN: token,
  } = process.env;
  if (
    !/^https:\/\/prometheus-[a-z0-9-]+\.grafana\.net\/api\/prom\/push$/.test(
      url,
    ) ||
    !/^[0-9]+$/.test(user) ||
    !token?.trim()
  )
    throw new Error(
      'Provide a Grafana Cloud Prometheus HTTPS write URL, numeric user and metrics:write token.',
    );
}

// Check the sender before removing its temporary storage.
export async function verifyDelivery(lastRequest) {
  for (let attempt = 0; attempt < 15; attempt++) {
    await delay(1000);
    const response = await fetch('http://127.0.0.1:19090/metrics', {
      signal: AbortSignal.timeout(3000),
    });
    const text = await response.text();
    function metric(name) {
      const line = text
        .split('\n')
        .find((row) =>
          row.startsWith('prometheus_remote_storage_' + name + '{'),
        );
      return Number(line?.split(' ').at(-1));
    }
    if (metric('samples_failed_total') > 0)
      throw new Error('Remote write rejected samples.');
    if (
      metric('samples_total') > 0 &&
      metric('samples_pending') === 0 &&
      metric('queue_highest_sent_timestamp_seconds') >= Math.floor(lastRequest)
    )
      return;
  }
  throw new Error('Remote write delivery could not be confirmed.');
}
