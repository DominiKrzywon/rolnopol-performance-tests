import console from 'node:console';
import { readFileSync, statSync } from 'node:fs';
import process from 'node:process';
import { healthOptions, sessionOptions } from '../tests/smoke/options.ts';
import {
  arrivalOptions,
  browsingOptions,
  users,
} from '../tests/load/options.ts';

const workloads = {
  Health: healthOptions,
  Session: sessionOptions,
  Arrival: arrivalOptions,
  Browsing: browsingOptions,
};

const { PROFILE, HEALTH, SESSION, MANUAL } = process.env;

function problem(message) {
  console.log('- ' + message);
  process.exitCode = 1;
}

function report(name, outcome, path, html = path) {
  console.log(`\n### ${name} (${outcome})\n`);
  if (outcome === 'skipped' || outcome === 'cancelled') return;
  if (outcome !== 'success') process.exitCode = 1;
  if (!statSync(`results/${html}.html`, { throwIfNoEntry: false })?.size)
    problem('Missing or empty HTML report.');

  try {
    const { metrics } = JSON.parse(
      readFileSync(`results/${path}.json`, 'utf8'),
    );
    const iterations = metrics.iterations.values.count;
    const requests = metrics.http_reqs.values;
    const checks = metrics.checks.values;
    const failures = metrics.http_req_failed.values.passes;
    const logins = metrics['http_reqs{operation:login}']?.values.count;
    const dropped = metrics.dropped_iterations?.values.count;

    console.log(
      `- Iterations: ${iterations}, HTTP requests: ${requests.count} (${requests.rate.toFixed(3)}/s including setup)`,
    );
    console.log(
      `- Checks: ${checks.passes} passed, ${checks.fails} failed. HTTP failures: ${failures}`,
    );
    if (name === 'Arrival')
      console.log(`- Dropped starts: ${dropped ?? 'missing'}`);

    const options = workloads[name];
    let total = 0;

    for (const [metric, rules] of Object.entries(options.thresholds)) {
      for (const rule of rules) {
        const result = metrics[metric]?.thresholds?.[rule];

        if (!result) {
          problem(`Missing threshold: \`${metric} ${rule}\``);
          continue;
        }

        total++;
        if (result.ok !== true)
          problem(`Failed threshold: \`${metric} ${rule}\``);
      }
    }

    console.log(`- Thresholds evaluated: ${total}`);
    if (
      !total ||
      failures !== 0 ||
      checks.fails !== 0 ||
      checks.passes !== 2 * requests.count
    )
      problem('Unexpected checks, failures or missing thresholds.');

    if (name === 'Health') {
      if (iterations !== options.iterations || requests.count !== iterations)
        problem('Expected one request per scheduled health iteration.');
    } else if (name === 'Session') {
      const scenario = options.scenarios.browsing;
      if (
        iterations !== scenario.vus * scenario.iterations ||
        requests.count !== 2 * scenario.vus + 4 * iterations
      )
        problem(
          'Expected registration and login per VU and four reads per iteration.',
        );
    } else {
      if (
        requests.count !== users + logins + 3 * iterations ||
        !(iterations > 0)
      )
        problem(
          'Expected two registrations, one login per active VU and three reads per iteration.',
        );
      if (name === 'Arrival' && dropped !== 0)
        problem('Expected zero dropped starts.');
    }
  } catch (error) {
    problem(`Missing or invalid JSON report (${error.code ?? error.name}).`);
  }
}

switch (PROFILE) {
  case 'smoke':
    report('Health', HEALTH, 'smoke/summary', 'smoke/report');
    report('Session', SESSION, 'smoke/session');
    break;
  case 'load':
    report('Browsing', MANUAL, 'load/browsing');
    break;
  case 'arrival':
    report('Arrival', MANUAL, 'load/arrival');
    break;
  default:
    throw new Error('Unknown workload');
}
