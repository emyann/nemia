/** A walled session's own temp folder (`session-temp.ts`), on real folders: how it is made, whose it is, and how it goes. */
import { test, vi, type TestContext } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { sessionTempGone, sessionTempMade, sessionTempOf } from './session-temp.ts';

/** The user's temp folder for one test. */
const temped = (t: TestContext) => {
  const tmp = scratch('ae-session-temp-');
  vi.stubEnv('TMPDIR', tmp);
  t.onTestFinished(() => void vi.unstubAllEnvs());
  return tmp;
};

test("it is made anew and empty inside the user's, for its user alone, and goes with all in it", (t) => {
  const tmp = temped(t);
  const made = sessionTempMade('/store', 'ae/t/1');
  assert.deepEqual([path.dirname(made), fs.statSync(made).mode & 0o777], [tmp, 0o700]);
  fs.writeFileSync(path.join(made, 'left'), 'before');
  assert.equal(sessionTempMade('/store', 'ae/t/1'), made);
  assert.deepEqual(fs.readdirSync(made), []);
  sessionTempGone('/store', 'ae/t/1');
  sessionTempGone('/store', 'ae/t/1');
  assert.deepEqual(fs.readdirSync(tmp), []);
});

test('REFUSED: a link its session left in its place is followed neither as it is made nor as it goes', (t) => {
  temped(t);
  const elsewhere = scratch('ae-session-temp-elsewhere-');
  fs.writeFileSync(path.join(elsewhere, 'kept'), 'kept');
  const at = sessionTempOf('/store', 'ae/t/1');
  fs.symlinkSync(elsewhere, at);
  assert.equal(fs.lstatSync(sessionTempMade('/store', 'ae/t/1')).isDirectory(), true);
  sessionTempGone('/store', 'ae/t/1');
  fs.symlinkSync(elsewhere, at);
  sessionTempGone('/store', 'ae/t/1');
  assert.equal(fs.lstatSync(at, { throwIfNoEntry: false }), undefined);
  assert.deepEqual(fs.readdirSync(elsewhere), ['kept']);
});

test('two sessions share none, nor one name in two stores', () => {
  const each = [sessionTempOf('/store', 'ae/t/1'), sessionTempOf('/store', 'ae/t/2'), sessionTempOf('/other', 'ae/t/1')];
  assert.equal(new Set(each).size, each.length, each.join(' '));
});
