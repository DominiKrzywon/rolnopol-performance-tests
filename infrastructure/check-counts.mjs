import assert from 'node:assert/strict';
import { log } from 'node:console';

export function checkCounts(before, after, fresh, users) {
  log('Before registration:', before);
  log('After registration:', after);
  log('After recreation:', fresh);

  assert.equal(after, before + users, 'Registration count mismatch');
  assert.equal(fresh, before, 'User count was not reset');

  log('Registration and reset counts passed.');
}
