import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync, cpSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import {
  referencePlan,
  saveManifest,
  validateReference,
  verifyArtifacts,
  finishBaseline,
  validateManifest,
} from './baseline.mjs';
import { verifySeries, verifyRun } from './verify-baseline.mjs';
import { bytes } from './monitor.mjs';
import { dispersion, summarize } from './repeatability.mjs';

function fixture() {
  const { planned } = referencePlan();
  const threshold = (values) => ({
    values,
    thresholds: { expected: { ok: true } },
  });
  const summary = {
    variant: 'c',
    seconds: 300,
    planned,
    metrics: {
      mixed_start_ms: { values: { value: 1000 } },
      http_reqs: { values: { count: 670 } },
      iterations: threshold({ count: 610 }),
      checks: threshold({ passes: 1348, fails: 0 }),
      http_req_failed: threshold({ rate: 0 }),
      dropped_iterations: threshold({ count: 0 }),
    },
  };
  const mix = {
    streams: Object.fromEntries(
      Object.entries(planned).map(([name, samples]) => [
        name,
        { samples, errors: 0, late: 0, p95Ms: 5 },
      ]),
    ),
    support: {
      register: 14,
      login: 20,
      financialAccount: 8,
      fundAccount: 2,
      createField: 12,
      createOffer: 12,
      fields: 2,
    },
    offerCount: { min: 34, max: 34 },
    offerBodyChars: { min: 9600, max: 9700 },
  };
  return { summary, mix };
}

function manifest(order = 1) {
  const service = { cpus: 2, memory: 536870912, image: 'image', id: 'id' };
  const revision = 'a'.repeat(40);
  const hash = 'b'.repeat(64);
  return {
    schemaVersion: 1,
    session: 'local1',
    order,
    run: 'soak-mixed-full-c-default-' + order,
    startedAt: order,
    finishedAt: 400000 + order,
    status: 'valid',
    cleanup: true,
    application: { revision, version: '1' },
    tests: { revision, dirty: false, workload: hash, analysis: hash },
    environment: {
      runner: 'local',
      os: 'Linux',
      cpu: 'CPU',
      cpus: 4,
      memory: 8192,
      engine: '29',
      dockerOS: 'Linux',
      dockerCPUs: 4,
      dockerMemory: 8192,
      node: '26',
      compose: '5',
      k6: '2.4.0',
      monitoringImages: ['a', 'b', 'c'],
      monitoring: 'local',
      scrapeInterval: '2s',
      cloud: false,
      ledgerProbe: true,
      data: 'fresh',
      containers: { rolnopol: service, k6: service },
    },
    workload: referencePlan(),
    telemetry: {
      series: 8,
      missedPolls: 0,
      incompleteBytes: 0,
      maxGapMs: 2000,
    },
    result: { ...fixture().mix, artifacts: hash },
  };
}

function archive(t) {
  const dir = mkdtempSync(join(tmpdir(), 'baseline-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const { summary, mix } = fixture();
  const record = manifest();
  const run = record.run;
  const point = (metric, value) =>
    JSON.stringify({
      type: 'Point',
      metric,
      data: { tags: { testid: run }, value },
    });
  const samples = [
    point('mixed_start_ms', 1000),
    ...Array(670).fill(point('http_req_duration', 1)),
    ...Array(1348).fill(point('checks', 1)),
  ].join('\n');
  writeFileSync(join(dir, 'samples.jsonl'), samples);
  writeFileSync(join(dir, 'mixed-full-c.json'), JSON.stringify(summary));
  writeFileSync(join(dir, 'mix.json'), JSON.stringify(mix));
  writeFileSync(join(dir, 'writes.json'), JSON.stringify({ run }));
  record.result = verifyArtifacts(dir, run);
  saveManifest(dir, record);
  return { dir, record, samples };
}

test('full-c includes replacement logins and eight third checks', () => {
  const { summary, mix } = fixture();
  validateReference(summary, mix);
  mix.support.login -= 2;
  mix.support.register += 2;
  assert.throws(() => validateReference(summary, mix), /counts/);
});

test('reject failed or missing thresholds, dropped starts, late and sparse deliveries', () => {
  for (const change of [
    ({ summary }) => (summary.metrics.checks.thresholds.expected.ok = false),
    ({ summary }) => delete summary.metrics.iterations.thresholds,
    ({ summary }) => summary.metrics.dropped_iterations.values.count++,
    ({ mix }) => mix.streams.profile.late++,
    ({ mix }) => mix.streams.offers.samples--,
  ]) {
    const data = fixture();
    change(data);
    assert.throws(() => validateReference(data.summary, data.mix));
  }
});

test('Docker byte diagnostics identify the service and field', () => {
  assert.throws(() => bytes('--', 'k6.NetIO.rx'), /k6.NetIO.rx/);
  assert.throws(() => bytes('1..2MB'), /Incomplete/);
  assert.equal(bytes('1.5kB'), 1500);
});

test('a copied archive verifies offline and any file change is detected', (t) => {
  const { dir } = archive(t);
  const destination = mkdtempSync(join(tmpdir(), 'copied-baseline-'));
  t.after(() => rmSync(destination, { recursive: true, force: true }));
  cpSync(dir, destination, { recursive: true });
  assert.deepEqual(verifyRun(destination), verifyRun(dir));
  writeFileSync(
    join(dir, 'writes.json'),
    JSON.stringify({ run: manifest().run, modified: true }),
  );
  assert.throws(() => verifyRun(dir), /evidence changed/);
});

test('foreign samples, stale windows, partial files and safety stops fail closed', (t) => {
  const { dir, samples } = archive(t);
  for (const content of [
    samples.replace(manifest().run, 'foreign'),
    samples.replace('1000', '1001'),
    samples.split('\n').slice(0, -1).join('\n'),
  ]) {
    writeFileSync(join(dir, 'samples.jsonl'), content);
    assert.throws(() => verifyRun(dir), /Foreign|window|Incomplete/);
  }
  writeFileSync(join(dir, 'stop.json'), '{}');
  assert.throws(() => verifyRun(dir), /Stopped/);
});

test('cleanup failure leaves invalid evidence', (t) => {
  const { dir, record } = archive(t);
  finishBaseline(dir, record, 'fixture', true, false);
  assert.equal(record.status, 'invalid');
  assert.equal(record.cleanup, false);
  assert.throws(() => verifyRun(dir), /Invalid/);
});

test('valid runs require complete metadata and fresh telemetry', () => {
  const record = manifest();
  validateManifest(record);
  record.telemetry.maxGapMs = 30000;
  assert.throws(() => validateManifest(record), /Invalid/);
  delete record.environment.cpu;
  assert.throws(() => validateManifest(record), /Incomplete/);
});

test('only distinct runs with matching controlled inputs form a reference series', () => {
  const a = manifest(),
    b = manifest(2);
  verifySeries([a, b]);
  assert.throws(() => verifySeries([a, a]), /Duplicate/);
  b.environment.runner = 'github-hosted';
  assert.throws(() => verifySeries([a, b]), /Incomparable/);
  b.status = 'pilot';
  b.tests.dirty = true;
  validateManifest(b);
  assert.throws(() => verifySeries([a, b]), /Pilot/);
});

test('only equal ordered layers on the same platform can replace different image indexes', () => {
  const a = manifest(),
    b = manifest(2);
  for (const record of [a, b]) {
    const image = 'sha256:' + String(record.order).repeat(64);
    const containers = record.environment.containers;
    containers.rolnopol = { ...containers.rolnopol, id: image };
    record.runtime = {
      run: record.run,
      image,
      layers: ['sha256:' + 'a'.repeat(64), 'sha256:' + 'b'.repeat(64)],
      platform: 'linux/amd64',
    };
  }
  verifySeries([a, b]);
  b.runtime.platform = 'linux/arm64';
  assert.throws(() => verifySeries([a, b]), /Incomparable/);
  b.runtime.platform = a.runtime.platform;
  b.runtime.layers.reverse();
  assert.throws(() => verifySeries([a, b]), /Incomparable/);
  b.runtime.image = a.runtime.image;
  assert.throws(() => verifySeries([a, b]), /Invalid runtime/);
  delete b.runtime;
  assert.throws(() => verifySeries([a, b]), /Incomparable/);
});

test('MAD uses unrounded per-run observations and retains a slow outlier', () => {
  assert.deepEqual(dispersion([100, 5, 4, 6, 3]), {
    minMs: 3,
    maxMs: 100,
    medianMs: 5,
    madMs: 1,
    relativeMadPercent: 20,
  });
  assert.equal(dispersion([0, 0, 1]).relativeMadPercent, null);
  assert.equal(dispersion([1, 1, 1]).madMs, 0);
  assert.equal(dispersion([1, 2, 3, 4]).medianMs, 2.5);
  for (const values of [[], [null], [NaN], [-1]])
    assert.throws(() => dispersion(values));
});

function references() {
  return [1, 2, 3, 4, 5].map((i) => {
    const record = manifest(i * 500000);
    record.session = i < 4 ? 'first' : 'second';
    record.order = i < 4 ? i : i - 3;
    record.result.streams.profile.p95Ms = i;
    record.peaks = {
      cpu_percent: { rolnopol: 5, k6: 1 },
      memory_bytes: { rolnopol: 5000, k6: 3000 },
    };
    return record;
  });
}

test('five ordered independent observations per stream, without validation data', () => {
  const records = references();
  const report = summarize([...records].reverse());
  assert.equal(report.profile.medianMs, 3);
  assert.equal(report.offers.medianMs, 5);
  assert.deepEqual(
    report.runs.map((r) => r.run),
    records.map((r) => r.run),
  );
  assert.throws(() => summarize(records.slice(1)), /five/);
  assert.throws(() => summarize([...records, manifest()]), /five/);
  records[0].finishedAt = records[1].startedAt + 1;
  assert.throws(() => summarize(records), /Overlapping/);
});

test('one session, reversed order or missing resource evidence cannot qualify', () => {
  const records = references();
  records[0].order = 4;
  assert.throws(() => summarize(records), /Session order/);
  records.forEach((r, i) => {
    r.session = 'one';
    r.order = i + 1;
  });
  assert.throws(() => summarize(records), /two sessions/);
  delete records[2].peaks.memory_bytes.k6;
  assert.throws(() => summarize(records), /resource peaks/);
});
