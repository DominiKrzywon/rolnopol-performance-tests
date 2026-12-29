import console from 'node:console';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import process from 'node:process';
import { isDeepStrictEqual } from 'node:util';
import {
  runtimeIdentity,
  validateManifest,
  verifyArtifacts,
} from './baseline.mjs';

export function verifyRun(directory) {
  const record = JSON.parse(
    readFileSync(resolve(directory, 'manifest.json'), 'utf8'),
  );

  validateManifest(record);
  if (
    !isDeepStrictEqual(
      record.result,
      verifyArtifacts(directory, record.run, !record.result.portable),
    )
  )
    throw new Error('Baseline evidence changed');

  // The initial pinned series recorded docker inspect beside its original manifests.
  const sidecar = resolve(directory, 'runtime.json');

  if (existsSync(sidecar)) {
    if (record.runtime) throw new Error('Ambiguous runtime identity');
    record.runtime = JSON.parse(readFileSync(sidecar, 'utf8'));
  }

  comparableEnvironment(record);

  return record;
}

export function comparableEnvironment({ environment, run, runtime }) {
  if (runtime === undefined) return environment;
  if (
    runtime.run !== run ||
    runtime.image !== environment.containers.rolnopol.id ||
    !/^sha256:[a-f0-9]{64}$/.test(runtime.image) ||
    !Array.isArray(runtime.layers) ||
    !runtime.layers.length ||
    runtime.layers.some((layer) => !/^sha256:[a-f0-9]{64}$/.test(layer)) ||
    !/^linux\/[a-z0-9_]+$/.test(runtime.platform)
  )
    throw new Error('Invalid runtime identity');

  // Compare ordered filesystem layers. Keep the original build ID in each run.
  const { containers } = environment;
  const { cpus, memory, image } = containers.rolnopol;

  return {
    ...environment,
    containers: {
      ...containers,
      rolnopol: {
        cpus,
        memory,
        image,
        layers: runtime.layers,
        platform: runtime.platform,
      },
    },
  };
}

export function verifySeries(records) {
  const ids = new Set();
  const positions = new Set();
  const first = records[0];

  for (const record of records) {
    validateManifest(record);
    if (record.status !== 'valid')
      throw new Error('Pilot excluded from reference series');

    const position = record.session + ':' + record.order;

    if (ids.has(record.run) || positions.has(position))
      throw new Error('Duplicate baseline run or session position');

    ids.add(record.run);
    positions.add(position);
    if (
      !isDeepStrictEqual(
        comparableEnvironment(first),
        comparableEnvironment(record),
      )
    )
      throw new Error('Incomparable environment');

    for (const key of ['tests', 'application', 'workload']) {
      if (!isDeepStrictEqual(first[key], record[key]))
        throw new Error('Incomparable ' + key);
    }

    if (!isDeepStrictEqual(first.result.offerCount, record.result.offerCount))
      throw new Error('Incomparable offer count');
  }
}

if (import.meta.main) {
  const capture = process.argv[2] === '--capture-runtime';
  const dirs = process.argv.slice(capture ? 3 : 2);

  if (capture && dirs.length !== 1)
    throw new Error('Capture one pinned archive before rebuilding');

  const records = dirs.map(verifyRun);

  if (capture) {
    const [record] = records;

    if (record.runtime || record.status !== 'valid')
      throw new Error('Expected a clean run without runtime evidence');

    record.runtime = runtimeIdentity(
      record.run,
      record.environment.containers.rolnopol.id,
    );
    comparableEnvironment(record);
    writeFileSync(
      resolve(dirs[0], 'runtime.json'),
      JSON.stringify(record.runtime, null, 2) + '\n',
      { flag: 'wx' },
    );
  }

  if (!records.length)
    throw new Error('Provide one or more full-c directories');
  if (records.length > 1) verifySeries(records);

  for (const { run, status, result, telemetry } of records)
    console.log(run, status, {
      profileP95Ms: result.streams.profile.p95Ms,
      offersP95Ms: result.streams.offers.p95Ms,
      telemetry,
    });
}
