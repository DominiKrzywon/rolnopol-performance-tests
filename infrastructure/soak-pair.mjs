import { spawnSync } from 'node:child_process';
import process from 'node:process';

const [duration, order = 'cb'] = process.argv.slice(2);

if (
  !['10m', '30m'].includes(duration) ||
  !['cb', 'bc'].includes(order) ||
  process.argv.length > 4
)
  throw new Error('Choose 10m or 30m and optionally cb or bc');

for (const variant of order) {
  const result = spawnSync(
    process.execPath,
    ['infrastructure/smoke.mjs', 'soak', duration + '-' + variant],
    { stdio: 'inherit' },
  );

  if (result.error) throw result.error;
  if (result.status !== 0) {
    process.exitCode = result.status ?? 1;
    break;
  }
}
