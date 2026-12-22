import assert from 'node:assert/strict';
import { log } from 'node:console';

export function checkCounts(before, after, fresh, users) {
  log('Before registration:', before);
  log('After registration:', after);
  log('After recreation:', fresh);

  assert.equal(after, before + users, 'Registration count mismatch');
  assert.equal(after, fresh + users, 'User count was not reset');

  log('Registration count passed. Reset still needs manual verification.');
}
