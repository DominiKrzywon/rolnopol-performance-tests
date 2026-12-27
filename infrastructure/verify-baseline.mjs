import console from 'node:console';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import process from 'node:process';
import { isDeepStrictEqual } from 'node:util';
import { validateManifest, verifyArtifacts } from './baseline.mjs';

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
  return record;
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
    for (const key of ['tests', 'application', 'environment', 'workload']) {
      if (!isDeepStrictEqual(first[key], record[key]))
        throw new Error('Incomparable ' + key);
    }
    if (!isDeepStrictEqual(first.result.offerCount, record.result.offerCount))
      throw new Error('Incomparable offer count');
  }
}

if (import.meta.main) {
  const records = process.argv.slice(2).map(verifyRun);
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
