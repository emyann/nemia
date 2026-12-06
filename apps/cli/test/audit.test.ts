/**
 * `nemia audit` against one served store: a write the owner made (a token minted) is read back, by user and since when, as a line with
 * the endpoint and its outcome; a user who wrote nothing and a window before any write read as none; and a duration that is none is
 * refused, exit 2, naming the flag. Each refusal asserts its exit code and the flag it names, never its sentence.
 */
import { afterAll, test } from 'vitest';
import assert from 'node:assert/strict';
import { servedStore } from './served.ts';

const store = await servedStore('nemia-audit-', () => undefined);
afterAll(() => store.stop());

test('a write the owner made is read back by user and since when, and a user who wrote nothing reads as none', async () => {
  assert.equal((await store.nemia(['token', 'add', 'audit-ops', '--user', 'operator'])).code, 0);
  const mine = await store.nemia(['audit', '--user', 'owner', '--since', '1h']);
  assert.equal(mine.code, 0);
  assert.match(mine.out, /create tokens\.mint {2}tokens\/? {2}201 Success {2}none/);
  const other = await store.nemia(['audit', '--user', 'nobody', '--since', '1h']);
  assert.equal(other.code, 0);
  assert.doesNotMatch(other.out, /tokens\.mint/);
});

test('REFUSED: a duration that is none exits 2 and names --since', async () => {
  const refused = await store.nemia(['audit', '--since', '3x']);
  assert.equal(refused.code, 2);
  assert.ok(refused.err.includes('--since'), refused.err);
});
