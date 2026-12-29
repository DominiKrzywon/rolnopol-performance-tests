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

// Only expose status codes and known error identifiers from receiver logs.
export function deliveryReason(logs) {
  const lines = logs
    .split('\n')
    .filter((line) => /component=remote|remote_name=/.test(line));
  const codes = new Set();

  for (const line of lines) {
    for (const match of line.matchAll(
      /(?:HTTP status |status(?:_code)?[= :]+|HTTP\/\d\.\d )([45]\d\d)\b/gi,
    ))
      codes.add('HTTP ' + match[1]);

    for (const match of line.matchAll(/\berr-mimir-[a-z0-9-]+\b/g))
      codes.add(match[0]);

    if (/out of order|out-of-order/i.test(line))
      codes.add('out-of-order samples');
    if (/duplicate sample/i.test(line)) codes.add('duplicate samples');
    if (/deadline exceeded|i\/o timeout/i.test(line)) codes.add('timeout');
  }

  return [...codes].join(', ') || 'No receiver status in Prometheus logs';
}

// Check the sender before removing its temporary storage.
export async function verifyDelivery(lastRequest) {
  let counters;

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

    const failed = metric('samples_failed_total');
    const pending = metric('samples_pending');
    counters = `failed=${failed}, pending=${pending}, retried=${metric('samples_retried_total')}`;
    if (failed > 0)
      throw new Error('Remote write rejected samples: ' + counters);

    if (
      metric('samples_total') > 0 &&
      pending === 0 &&
      metric('queue_highest_sent_timestamp_seconds') >= Math.floor(lastRequest)
    )
      return;
  }

  throw new Error('Remote write delivery could not be confirmed: ' + counters);
}
