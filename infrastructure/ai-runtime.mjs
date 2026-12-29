import { execFileSync, execFile } from 'node:child_process';
import { randomUUID, createHash } from 'node:crypto';
import { setInterval, clearInterval } from 'node:timers';
import { promisify } from 'node:util';
import { lstatSync, createReadStream } from 'node:fs';
import { cpus, freemem } from 'node:os';
import { resolve } from 'node:path';
import { env, platform } from 'node:process';

export const image =
  'ghcr.io/ggml-org/llama.cpp@sha256:4224552e8c8a32dccb32d6344b54b28c1c473800d3946449ed1c4c10eb44a7b1';
export const digest =
  '7485fe6f11af29433bc51cab58009521f205840f5b4ae3a32fa7f92e8534fdf5';
const file = resolve('results/ai/Qwen3-4B-Q4_K_M.gguf');
const name = 'rolnopol-local-assistant';
const host = 'npipe:////./pipe/dockerDesktopLinuxEngine';

// The guard runs in the same container as inference. Never interpolate model data.
const guard = `
set -eu
cd /sys/fs/cgroup
test "$(ls /sys/class/net)" = lo
test "$(cat cpu.max)" = "200000 100000"
test "$(cat cpuset.cpus.effective)" = 0-1
test "$(cat memory.max)" = 4294967296
test "$(cat memory.swap.max)" = 0
test -r memory.peak
cd /app
timeout -k 2 90 ./llama-completion "$@"
printf '\\npeak=%s\\n' "$(cat /sys/fs/cgroup/memory.peak)"
`;

export function dockerArgs(path, prompt, grammar) {
  return [
    'run',
    '--name',
    name,
    '--rm',
    '--pull=never',
    '--network=none',
    '--cpus=2',
    '--cpuset-cpus=0,1',
    '--memory=4g',
    '--memory-swap=4g',
    '--pids-limit=32',
    '--read-only',
    '--cap-drop=ALL',
    '--security-opt=no-new-privileges',
    '--mount',
    'type=bind,source=' + path + ',target=/model.gguf,readonly',
    '--entrypoint=/bin/sh',
    image,
    '-ec',
    guard,
    'guard',
    '-m',
    '/model.gguf',
    '-ngl',
    '0',
    '-t',
    '2',
    '-tb',
    '2',
    '-c',
    '2048',
    '-n',
    '96',
    '--temp',
    '0',
    '--seed',
    '14',
    '--no-display-prompt',
    '--no-conversation',
    '--no-warmup',
    '--no-repack',
    '-b',
    '128',
    '-ub',
    '128',
    '--no-escape',
    '--grammar',
    grammar,
    '-p',
    prompt,
  ];
}

function options(timeout) {
  return {
    env: {
      PATH: env.PATH,
      SystemRoot: env.SystemRoot,
      USERPROFILE: env.USERPROFILE,
    },
    encoding: 'utf8',
    windowsHide: true,
    timeout,
    maxBuffer: 65536,
  };
}

function docker(args) {
  return execFileSync(
    'docker',
    ['--host', host, ...args],
    options(8000),
  ).trim();
}

function cpuTime() {
  let total = 0,
    idle = 0;
  for (const { times } of cpus()) {
    idle += times.idle;
    for (const value of Object.values(times)) total += value;
  }
  return { total, idle };
}

export function saturated(previous, current) {
  return (
    current.total > previous.total &&
    current.idle - previous.idle < (current.total - previous.total) * 0.1
  );
}

export async function infer(prompt, grammar) {
  if (platform !== 'win32' || cpus().length < 4 || freemem() < 8 * 1024 ** 3)
    return { status: 'skipped-host' };
  const model = lstatSync(file, { throwIfNoEntry: false });
  if (!model?.isFile() || model.size !== 2497280256)
    return { status: 'skipped-model' };
  try {
    const hash = createHash('sha256');
    for await (const chunk of createReadStream(file, {
      highWaterMark: 1048576,
    }))
      hash.update(chunk);
    if (hash.digest('hex') !== digest) return { status: 'skipped-digest' };
  } catch {
    return { status: 'skipped-model' };
  }
  try {
    if (docker(['ps', '-q'])) return { status: 'skipped-busy' };
    docker(['image', 'inspect', '--format', '{{.Id}}', image]);
  } catch {
    return { status: 'skipped-runtime' };
  }

  const label = 'rolnopol.inference=' + randomUUID();
  const args = dockerArgs(file, prompt, grammar);
  args.splice(1, 0, '--label', label);
  function stop() {
    const id = docker(['ps', '-q', '--filter', 'label=' + label]);
    if (id) docker(['kill', id]);
  }
  let previous = cpuTime(),
    busy = 0,
    pressure = false;
  const timer = setInterval(() => {
    const current = cpuTime();
    busy = saturated(previous, current) ? busy + 1 : 0;
    previous = current;
    if (freemem() < 4 * 1024 ** 3 || busy >= 3) {
      pressure = true;
      try {
        stop();
      } catch {
        /* Retry on the next sample. */
      }
    }
  }, 2000);
  try {
    const run = await promisify(execFile)(
      'docker',
      ['--host', host, ...args],
      options(150000),
    );
    if (pressure) return { status: 'host-pressure' };
    const output = run.stdout.trim();
    const match = /^([\s\S]+)\npeak=(\d+)$/.exec(output);
    if (!match) return { status: 'invalid-output' };
    return {
      status: 'generated',
      text: match[1].trim().replace(/ \[end of text\]$/, ''),
      peakBytes: Number(match[2]),
    };
  } catch (error) {
    if (pressure) return { status: 'host-pressure' };
    if (error.killed) {
      try {
        stop();
      } catch {
        return { status: 'check-container' };
      }
      return { status: 'timeout' };
    }
    return {
      status: error.code === 124 ? 'timeout' : 'isolation-or-runtime-failure',
    };
  } finally {
    clearInterval(timer);
  }
}
