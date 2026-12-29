import { execFile, execFileSync, spawn } from 'node:child_process';
import console from 'node:console';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { promisify } from 'node:util';
import process from 'node:process';
import { checkSpace, soakStop } from './soak.mjs';
import { mixedSchedule } from '../tests/mixed/profiles.ts';
import { deliveryReason, verifyDelivery } from './cloud.mjs';
import { saveMix } from './mixed.mjs';
import { saveManifest } from './baseline.mjs';
import { saveBreakpoint } from './breakpoint.mjs';
import { schedules } from '../tests/stress/schedule.ts';
import { points, saveAnalysis, stopReason } from './pressure.mjs';
/* global fetch, AbortSignal */

const docker = promisify(execFile);

export function bytes(value, field = '') {
  const match = value?.trim().match(/^(\d+(?:\.\d+)?)([kKMGT]?)(i?)B$/);

  if (!match)
    throw new Error(('Incomplete Docker stats byte reading ' + field).trim());

  const [, amount, prefix, binary] = match;
  const base = binary ? 1024 : 1000;
  const exponent = ' KMGT'.indexOf(prefix.toUpperCase());

  return Number(amount) * base ** exponent;
}

async function sample(app, generator, run, snapshot, soak) {
  const { stdout } = await docker(
    'docker',
    ['stats', '--no-stream', '--format', '{{json .}}', app, generator],
    { timeout: 8000 },
  );
  const lines = [];
  const services = new Set();
  let memoryPressure = false;

  for (const row of stdout.trim().split('\n')) {
    const stats = JSON.parse(row);
    const service = stats.Name === generator ? 'k6' : 'rolnopol';
    services.add(service);

    const labels = '{testid="' + run + '",service="' + service + '"}';
    const [received, sent] = stats.NetIO?.split('/') ?? [];
    const rx = bytes(received, service + '.NetIO.rx');
    const tx = bytes(sent, service + '.NetIO.tx');
    const [used, limit] = stats.MemUsage?.split('/') ?? [];
    const memory = bytes(used, service + '.MemUsage.used');

    if (memory > 0.85 * bytes(limit, service + '.MemUsage.limit'))
      memoryPressure = true;

    lines.push(
      'docker_cpu_percent' + labels + ' ' + parseFloat(stats.CPUPerc),
      'docker_memory_bytes' + labels + ' ' + memory,
      'docker_received_bytes_total' + labels + ' ' + rx,
      'docker_sent_bytes_total' + labels + ' ' + tx,
    );
  }

  if (soak && services.size !== 2) throw new Error('Missing container stats');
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

async function saveWrites(
  directory,
  app,
  run,
  suite,
  settings,
  metrics,
  selector,
  port,
) {
  const { stdout } = await docker('docker', ['logs', app], {
    maxBuffer: 8 * 1024 * 1024,
  });
  const records = stdout
    .split('\n')
    .filter((line) => line.startsWith('PERF_LEDGER '))
    .map((line) => JSON.parse(line.slice('PERF_LEDGER '.length)));
  // All funding completes in setup before any VU starts.
  const funding =
    suite === 'volume'
      ? 0
      : metrics['http_reqs{operation:fundAccount}'].values.count;
  const samples = records.slice(funding);
  const expected =
    suite === 'mixed'
      ? (metrics['http_reqs{operation:transfer}']?.values.count ?? 0) +
        (metrics['http_reqs{operation:purchase}']?.values.count ?? 0)
      : metrics.iterations.values.count;

  if (
    samples.length !== expected ||
    samples.some(
      (s) =>
        s.writes !== 4 ||
        !(s.persistMs > 0 && s.heldMs >= s.persistMs && s.waitMs >= 0),
    )
  )
    throw new Error('Ledger timings do not match completed operations');

  const window = metrics[suite + '_window_epoch_ms'].values;
  const interval = Math.ceil(window.max - window.min);
  const peaks = {};

  for (const metric of ['cpu_percent', 'memory_bytes']) {
    const values = await query(
      port,
      `max_over_time(docker_${metric}${selector}[${interval}ms] @ ${window.max / 1000})`,
    );

    peaks[metric] = Object.fromEntries(
      values.map((item) => [item.metric.service, Number(item.value[1])]),
    );
    if (!['k6', 'rolnopol'].every((key) => Number.isFinite(peaks[metric][key])))
      throw new Error('Missing workload samples for ' + metric);
  }

  const medianMs = {};

  for (const key of ['waitMs', 'heldMs', 'persistMs']) {
    const values = samples.map((sample) => sample[key]).sort((a, b) => a - b);
    const middle = Math.floor(values.length / 2);
    medianMs[key] = !values.length
      ? null
      : values.length % 2
        ? values[middle]
        : (values[middle - 1] + values[middle]) / 2;
  }

  console.log('Ledger medians (ms)', medianMs);
  console.log('Sampled resource peaks', peaks);
  writeFileSync(
    resolve(directory, 'writes.json'),
    JSON.stringify(
      { run, suite, ...settings, medianMs, peaks, samples },
      null,
      2,
    ),
  );
}

// Docker inspect returns the application first and the generator second.
export function readContainerLimits(output) {
  const containers = output
    .trim()
    .split(/\r?\n/)
    .map((line) => {
      const [nanoCpus, memory, image, id] = line.split(' ');
      return {
        cpus: Number(nanoCpus) / 1e9,
        memory: Number(memory),
        image,
        id,
      };
    });

  if (containers.length !== 2) return;
  if (
    !containers.every(
      (c) => c.cpus === 2 && c.memory === 512 * 1024 ** 2 && c.image && c.id,
    )
  )
    return;

  const [rolnopol, k6] = containers;

  return { rolnopol, k6 };
}

async function verifyContainerLimits(app, generator, baseline, directory) {
  const { stdout } = await docker(
    'docker',
    [
      'inspect',
      '--format',
      '{{.HostConfig.NanoCpus}} {{.HostConfig.Memory}} {{.Config.Image}} {{.Image}}',
      app,
      generator,
    ],
    { timeout: 5000 },
  );

  const containers = readContainerLimits(stdout);

  if (!containers) return false;

  if (baseline) {
    baseline.environment.containers = containers;
    baseline.environment.k6 = containers.k6.image.split(':').at(-1);
    saveManifest(directory, baseline);
  }

  return true;
}

// The oldest timestamp across both containers and k6 determines freshness.
export function telemetryTime(series, now) {
  if (series.length !== 3) return;

  const timestamps = series.map((sample) => Number(sample.value?.[1]) * 1000);

  if (!timestamps.every((time) => Number.isFinite(time) && time > 0)) return;

  return Math.min(now, ...timestamps);
}

function reportDirectory(cloud, stages, run) {
  if (!cloud) return resolve('results/monitor', run);
  if (stages) return resolve('results/cloud', run);

  return resolve('results/load');
}

function scriptDirectory(profile, writes, stages) {
  if (profile === 'mixed') return 'mixed';
  if (writes) return 'stateful';

  return stages ? 'stress' : 'load';
}

export async function monitor(
  composeArgs,
  project,
  profile,
  cloud,
  writes,
  baseline,
) {
  const soak = writes?.soak;
  const mixed = profile === 'mixed';
  const script = profile === 'capacity' ? 'spike' : profile;
  const report = writes ? profile + '-' + writes.profile : script;

  const port = cloud ? 19090 : 9090;
  const stats = cloud ? 'results/cloud-stats' : 'results/telemetry';
  const snapshot = resolve(stats, 'metrics.txt');

  await query(port, 'vector(1)');

  const stages = schedules[report];
  const duration = stages?.reduce((sum, stage) => sum + stage.seconds, 0) ?? 60;

  const breakpoint = profile === 'breakpoint';
  const seconds = breakpoint
    ? 435
    : soak
      ? mixedSchedule(writes.profile).seconds
      : 50;
  const range = soak ? seconds + 600 + 's' : stages || writes ? '15m' : '5m';

  const start = Date.now();
  const prefix = soak && !breakpoint ? 'soak-' : '';
  const persistence = writes?.immediate ? 'immediate' : 'default';
  const workload = writes ? `${report}-${persistence}` : profile;
  const run = `${prefix}${workload}-${start}`;
  const directory = reportDirectory(cloud, stages, run);

  if (baseline) {
    mkdirSync(resolve('results/monitor'), { recursive: true });
    mkdirSync(directory);
    Object.assign(baseline, { run, startedAt: start });
    saveManifest(directory, baseline);
  } else mkdirSync(directory, { recursive: true });

  mkdirSync(stats, { recursive: true });
  writeFileSync(snapshot, '\n');

  const app = execFileSync('docker', [...composeArgs, 'ps', '-q', 'rolnopol'])
    .toString()
    .trim();
  const generator = project + '-generator';

  if (soak) checkSpace(directory, seconds);

  console.log('Monitoring testid=' + run);
  if (cloud) writeFileSync('results/cloud-run.txt', run + '\n');

  const dashboardPath = mixed
    ? 'rolnopol-mixed/mixed-workload'
    : 'rolnopol-writes/writes';
  const writeDashboard = `http://127.0.0.1:3001/d/${dashboardPath}?var-run=${run}&from=${start - 5000}`;

  if (writes) {
    console.log(directory);
    console.log(writeDashboard + '&to=now&refresh=5s');
  }

  if (!cloud && !writes)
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
      ...(writes
        ? ['-e', profile.toUpperCase() + '_PROFILE=' + writes.profile]
        : []),
      'k6',
      'run',
      '--tag',
      'testid=' + run,
      // CLI outputs replace K6_OUT, so name both destinations together.
      ...(stages || mixed || breakpoint
        ? [
            '--out',
            'experimental-prometheus-rw',
            '--out',
            'json=/results/samples.jsonl',
          ]
        : []),
      `/tests/${scriptDirectory(profile, writes, stages)}/${script}.test.ts`,
    ],
    { stdio: 'inherit' },
  );

  let running = true;
  let interrupted = false;
  const interrupt = () => {
    interrupted = true;
  };

  if (soak) {
    process.on('SIGINT', interrupt);
    process.on('SIGTERM', interrupt);
  }

  let verified = false;
  let lastTelemetry = start;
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
        memoryPressure = await sample(app, generator, run, snapshot, soak);

        if (soak && running) {
          if (!verified) {
            verified = await verifyContainerLimits(
              app,
              generator,
              baseline,
              directory,
            );
          }

          const current = await query(
            port,
            `timestamp(docker_memory_bytes{testid="${run}"} > 0) or timestamp(k6_vus{testid="${run}"})`,
          );

          lastTelemetry = telemetryTime(current, Date.now()) ?? lastTelemetry;
        }
      } catch (error) {
        // The generator can disappear while Docker is collecting stats.
        if (baseline) {
          baseline.telemetry.missedPolls++;
          if (error.message.startsWith('Incomplete Docker stats')) {
            baseline.telemetry.incompleteBytes++;
            baseline.telemetry.lastIncomplete = error.message;
          }
        }

        if (running && error.stderr?.trim() === 'EOF')
          await Promise.race([finished, delay(1000)]);
        if (running) console.warn(error.message);
      }

      if (running && soak) {
        if (interrupted) throw new Error('Manual interrupt');
        if (memoryPressure) throw new Error('Container memory above 85%');
        if (!verified && Date.now() - start > 15000)
          throw new Error('Unverified container limits');

        checkSpace(directory);

        const samples = points(directory);
        const now = Date.now();

        if (baseline)
          baseline.telemetry.maxGapMs = Math.max(
            baseline.telemetry.maxGapMs,
            now - lastTelemetry,
          );

        const reason = soakStop(
          samples,
          now,
          start + (seconds + 600) * 1000,
          lastTelemetry,
        );

        if (reason) throw new Error(reason);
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

    if (soak && interrupted) throw new Error('Manual interrupt');
    if (soak && !verified) throw new Error('Unverified container limits');
    if (code !== 0) throw new Error('Monitored k6 exited with ' + code);
  } catch (error) {
    if (soak) {
      if (running || interrupted)
        await docker('docker', ['stop', '-t', '5', generator], {
          timeout: 15000,
        }).catch(() => child.kill());
      writeFileSync(
        resolve(directory, 'stop.json'),
        JSON.stringify({
          run,
          reason: error.message,
          time: Date.now(),
          settlement: 'unverified',
        }),
      );
    }
    throw error;
  } finally {
    if (soak) {
      process.off('SIGINT', interrupt);
      process.off('SIGTERM', interrupt);
    }
    writeFileSync(snapshot, '\n');
  }

  const summary = JSON.parse(
    readFileSync(resolve(directory, report + '.json'), 'utf8'),
  );
  const { metrics } = summary;

  if (mixed) {
    const mix = saveMix(directory, summary);
    if (soak && Object.values(mix.streams).some((stream) => stream.late))
      throw new Error('Late soak completion. Inspect mix.json');
  }
  if (stages) saveAnalysis(directory, stages, metrics, profile);

  const selector = `{testid="${run}"}`;
  const counters = ['http_reqs', 'iterations'];

  if (writes && !mixed)
    counters.push(
      profile === 'purchase' ? 'successful_purchases' : 'successful_transfers',
    );

  for (const name of counters) {
    const [sample] = await query(
      port,
      `sum(last_over_time(k6_${name}_total${selector}[${range}]))`,
    );

    if (!sample) throw new Error('Missing Prometheus series for ' + name);

    const count = Number(sample.value[1]);

    if (count !== metrics[name].values.count)
      throw new Error(name + ' mismatch: ' + count);

    console.log(name, count);
  }

  const resourceMetrics = [
    'cpu_percent',
    'memory_bytes',
    'received_bytes_total',
    'sent_bytes_total',
  ];

  const resourceQueries = resourceMetrics.map((metric) =>
    query(port, `count_over_time(docker_${metric}${selector}[${range}])`),
  );
  const resources = (await Promise.all(resourceQueries)).flat();

  console.log('Resource series:', resources.length);
  if (baseline) baseline.telemetry.series = resources.length;

  if (
    resources.length !== 8 ||
    resources.some((item) => Number(item.value[1]) < 2)
  )
    throw new Error('Incomplete Docker metrics');

  if (writes) {
    await saveWrites(
      directory,
      app,
      run,
      profile,
      writes,
      metrics,
      selector,
      port,
    );

    if (breakpoint) {
      const { demand, recovery } = saveBreakpoint(directory, summary);
      console.table(demand.windows);
      console.log('Candidate', demand.candidate, 'Drain ms', demand.drainMs);
      if (recovery) console.table(recovery.windows);
    }

    console.log(writeDashboard + '&to=' + Date.now());
  }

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
