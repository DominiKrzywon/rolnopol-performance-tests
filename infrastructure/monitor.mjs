import { execFile, execFileSync, spawn } from 'node:child_process';
import console from 'node:console';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { promisify } from 'node:util';
import { deliveryReason, verifyDelivery } from './cloud.mjs';
import { schedules } from '../tests/stress/schedule.ts';
import { points, saveAnalysis, stopReason } from './pressure.mjs';
/* global fetch, AbortSignal */

const docker = promisify(execFile);

function bytes(value) {
  const [, amount, prefix, binary] = value
    .trim()
    .match(/^([\d.]+)([kKMGT]?)(i?)B$/);
  return (
    Number(amount) *
    (binary ? 1024 : 1000) ** ' KMGT'.indexOf(prefix.toUpperCase())
  );
}

async function sample(app, generator, run, snapshot) {
  const { stdout } = await docker(
    'docker',
    ['stats', '--no-stream', '--format', '{{json .}}', app, generator],
    { timeout: 8000 },
  );
  const lines = [];
  let memoryPressure = false;
  for (const row of stdout.trim().split('\n')) {
    const stats = JSON.parse(row);
    const service = stats.Name === generator ? 'k6' : 'rolnopol';
    const labels = '{testid="' + run + '",service="' + service + '"}';
    const [rx, tx] = stats.NetIO.split('/').map(bytes);
    const memory = bytes(stats.MemUsage.split('/')[0]);
    if (memory > 0.85 * bytes(stats.MemUsage.split('/')[1]))
      memoryPressure = true;
    lines.push(
      'docker_cpu_percent' + labels + ' ' + parseFloat(stats.CPUPerc),
      'docker_memory_bytes' + labels + ' ' + memory,
      'docker_received_bytes_total' + labels + ' ' + rx,
      'docker_sent_bytes_total' + labels + ' ' + tx,
    );
  }
  writeFileSync(snapshot, lines.join('\n') + '\n');
  return memoryPressure;
}

async function query(port, expression) {
  const response = await fetch(
    `http://127.0.0.1:${port}/api/v1/query?query=` +
      encodeURIComponent(expression),
    { signal: AbortSignal.timeout(5000) },
  );
  if (!response.ok)
    throw new Error('Prometheus query failed: ' + response.status);
  return (await response.json()).data.result;
}

export async function monitor(composeArgs, project, profile, cloud) {
  const report = profile === 'capacity' ? 'spike' : profile;
  const port = cloud ? 19090 : 9090;
  const stats = cloud ? 'results/cloud-stats' : 'results/telemetry';
  const snapshot = resolve(stats, 'metrics.txt');
  await query(port, 'vector(1)');
  const stages = schedules[report];
  const duration = stages?.reduce((sum, stage) => sum + stage.seconds, 0) ?? 60;
  const range = stages ? '15m' : '5m';
  const start = Date.now();
  const run = profile + '-' + start;
  const directory =
    cloud && stages
      ? resolve('results/cloud', run)
      : cloud
        ? resolve('results/load')
        : resolve('results/monitor', run);
  mkdirSync(directory, { recursive: true });
  mkdirSync(stats, { recursive: true });
  writeFileSync(snapshot, '\n');
  const app = execFileSync('docker', [...composeArgs, 'ps', '-q', 'rolnopol'])
    .toString()
    .trim();
  const generator = project + '-generator';
  console.log('Monitoring testid=' + run);
  if (cloud) writeFileSync('results/cloud-run.txt', run + '\n');
  if (!cloud)
    console.log(
      `http://127.0.0.1:3001/d/${stages ? 'rolnopol-pressure' : 'rolnopol'}/rolnopol?var-run=${run}&from=${start - 5000}&to=${start + (duration + (stages ? 120 : 30)) * 1000}`,
    );
  const child = spawn(
    'docker',
    [
      ...composeArgs,
      'run',
      '--rm',
      '--no-deps',
      '--name',
      generator,
      '-v',
      directory + ':/results',
      '-e',
      'K6_WEB_DASHBOARD_EXPORT=/results/' + report + '.html',
      'k6',
      'run',
      '--tag',
      'testid=' + run,
      // CLI outputs replace K6_OUT, so name both destinations together.
      ...(stages
        ? [
            '--out',
            'experimental-prometheus-rw',
            '--out',
            'json=/results/samples.jsonl',
          ]
        : []),
      '/tests/' + (stages ? 'stress' : 'load') + '/' + report + '.test.ts',
    ],
    { stdio: 'inherit' },
  );
  let running = true;
  const finished = new Promise((resolve) => {
    child.once('close', (code) => {
      running = false;
      resolve(code);
    });
    child.on('error', (error) => console.error(error.message));
  });
  try {
    while (running) {
      await delay(500);
      if (!running) break;
      let memoryPressure;
      try {
        memoryPressure = await sample(app, generator, run, snapshot);
      } catch (error) {
        if (running) console.warn(error.message);
      }
      if (running && stages) {
        const reason = memoryPressure
          ? 'Container memory above 85%'
          : Date.now() - start > (duration + 120) * 1000
            ? 'Run timeout'
            : stopReason(points(directory), Date.now());
        if (reason) {
          await docker('docker', ['stop', '-t', '5', generator]);
          throw new Error(reason);
        }
      }
    }
    const code = await finished;
    if (code !== 0) throw new Error('Monitored k6 exited with ' + code);
  } finally {
    writeFileSync(snapshot, '\n');
  }

  const { metrics } = JSON.parse(
    readFileSync(resolve(directory, report + '.json'), 'utf8'),
  );
  if (stages) saveAnalysis(directory, stages, metrics, profile);
  const selector = '{testid="' + run + '"}';
  for (const name of ['http_reqs', 'iterations']) {
    const [sample] = await query(
      port,
      'sum(last_over_time(k6_' +
        name +
        '_total' +
        selector +
        '[' +
        range +
        ']))',
    );
    if (!sample) throw new Error('Missing Prometheus series for ' + name);
    const count = Number(sample.value[1]);
    if (count !== metrics[name].values.count)
      throw new Error(name + ' mismatch: ' + count);
    console.log(name, count);
  }
  const resources = (
    await Promise.all(
      [
        'cpu_percent',
        'memory_bytes',
        'received_bytes_total',
        'sent_bytes_total',
      ].map((metric) =>
        query(
          port,
          'count_over_time(docker_' + metric + selector + '[' + range + '])',
        ),
      ),
    )
  ).flat();
  console.log('Resource series:', resources.length);
  if (
    resources.length !== 8 ||
    resources.some((item) => Number(item.value[1]) < 2)
  )
    throw new Error('Incomplete Docker metrics');
  if (cloud) {
    const [last] = await query(
      port,
      'max(timestamp(k6_http_reqs_total' + selector + '))',
    );
    try {
      await verifyDelivery(Number(last?.value[1]));
    } catch (error) {
      const logs = await docker(
        'docker',
        [...composeArgs, 'logs', '--no-color', '--tail', '200', 'prometheus'],
        { timeout: 5000 },
      ).catch(() => null);
      const reason = logs
        ? deliveryReason(logs.stdout + '\n' + logs.stderr)
        : 'Prometheus logs unavailable';
      throw new Error(
        `Cloud export failed for ${run}. ${reason}. ${error.message}`,
        { cause: error },
      );
    }
    console.log('Remote write queue drained for', run);
  }
}
