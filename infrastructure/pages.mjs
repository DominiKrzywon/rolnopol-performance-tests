import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import process from 'node:process';
import { gzipSync } from 'node:zlib';
import { revision } from './app.mjs';

export function publication() {
  const { PROFILE, GITHUB_RUN_ID, TEST_ATTEMPT, GITHUB_SHA } = process.env;

  assert(['load', 'arrival'].includes(PROFILE));
  assert(/^\d+$/.test(GITHUB_RUN_ID) && /^\d+$/.test(TEST_ATTEMPT));
  assert(/^[a-f0-9]{40}$/.test(GITHUB_SHA));

  const lines = readFileSync('results/environment.txt', 'utf8').split(/\r?\n/);

  assert(lines.includes('Profile: ' + PROFILE));
  assert(lines.includes('Tests: ' + GITHUB_SHA));
  assert(lines.includes(`Run: ${GITHUB_RUN_ID} attempt ${TEST_ATTEMPT}`));
  assert(lines.includes('Rolnopol: 1.128.0 ' + revision));
  assert(lines.includes('grafana/k6:2.4.0'));

  const [, cpus, bytes] = lines
    .join('\n')
    .match(/^CPUs: (\d+) Memory \(bytes\): (\d+)$/m);
  const [, cloud] = lines.join('\n').match(/^Cloud export: (true|false)$/m);

  return {
    profile: PROFILE === 'load' ? 'browsing' : 'arrival',
    id: GITHUB_RUN_ID + '-' + TEST_ATTEMPT,
    revision: GITHUB_SHA,
    environment: `GitHub Actions Ubuntu 24.04, ${cpus} CPUs, ${(Number(bytes) / 2 ** 30).toFixed(2)} GiB RAM. Rolnopol 1.128.0 (${revision.slice(0, 7)}), k6 2.4.0. Cloud export ${cloud === 'true' ? 'on' : 'off'}.`,
  };
}

// Reviewed k6 2.4.0 HTML shell and static event data for each workload.
// Recheck the exported content before accepting a new fingerprint.
const metadata = {
  browsing: '1dc357c05549f5f731e887427d2a32c27a702c8c45fa966ad832c2385190e7e9',
  arrival: '3dde119209d5798445545453489089219ab91b9fb39322b40263b1fe248e1431',
};

function digest(value) {
  return createHash('sha256').update(value).digest('hex');
}

export function publicReport(html, payload, decoded, profile) {
  assert(
    digest(html.replace(payload, '')) ===
      '84773434525b7b1dd7f10af593071a0b1e744941aba619697c5a0b8f5d80659d',
    'Review changed k6 HTML',
  );

  const metrics = decoded
    .filter((e) => e.event === 'metric')
    .flatMap((e) => Object.entries(e.data))
    .sort();
  const fixed = ['config', 'param'].map((name) => {
    const matches = decoded.filter((e) => e.event === name);

    assert.equal(matches.length, 1);

    return matches[0].data;
  });

  assert(
    digest(JSON.stringify([...fixed, metrics])) === metadata[profile],
    'Review changed dashboard metadata',
  );

  const safe = decoded.map(({ event, data }) => {
    if (!['config', 'param', 'metric'].includes(event)) {
      assert(['start', 'stop', 'snapshot', 'cumulative'].includes(event));
      assert(
        data.every((row) => Array.isArray(row) && row.every(Number.isFinite)),
      );
    }
    return JSON.stringify({ event, data });
  });

  return html.replace(
    payload,
    gzipSync(safe.join('\n') + '\n').toString('base64'),
  );
}
