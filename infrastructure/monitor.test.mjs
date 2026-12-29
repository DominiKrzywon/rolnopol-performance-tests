import assert from 'node:assert/strict';
import test from 'node:test';
import { bytes, readContainerLimits, telemetryTime } from './monitor.mjs';

test('Docker byte readings reject unavailable values explicitly', () => {
  assert.equal(bytes(' 512MiB'), 512 * 1024 ** 2);
  assert.throws(() => bytes('--'), /Incomplete Docker stats/);
});

test('Docker byte diagnostics identify the service and field', () => {
  assert.throws(() => bytes('--', 'k6.NetIO.rx'), /k6.NetIO.rx/);
  assert.throws(() => bytes('1..2MB'), /Incomplete/);
  assert.equal(bytes('1.5kB'), 1500);
});

test('both containers must report two CPUs, 512 MiB and image identities', () => {
  const app = '2000000000 536870912 app:local sha256:app';
  const generator = '2000000000 536870912 grafana/k6:2.4.0 sha256:k6';
  const output = [app, generator].join('\r\n');

  const containers = readContainerLimits(output);

  assert.equal(containers.rolnopol.cpus, 2);
  assert.equal(containers.k6.image, 'grafana/k6:2.4.0');
  assert.equal(readContainerLimits(app), undefined);
  assert.equal(
    readContainerLimits(output.replace('536870912', '0')),
    undefined,
  );
  assert.equal(
    readContainerLimits(output.replace('2000000000', '0')),
    undefined,
  );
  assert.equal(readContainerLimits(output.replace('sha256:k6', '')), undefined);
});

test('missing or malformed telemetry cannot refresh the watchdog', () => {
  const series = (...times) => times.map((time) => ({ value: [0, time] }));

  assert.equal(telemetryTime(series('5', '4.5', '6'), 7000), 4500);
  assert.equal(telemetryTime(series('5', '6', '7'), 4000), 4000);
  assert.equal(telemetryTime(series('5', '6'), 7000), undefined);
  assert.equal(telemetryTime(series('5', 'NaN', '6'), 7000), undefined);
});
