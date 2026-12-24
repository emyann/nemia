/**
 * `nemia audit` against one served store: a write the owner made (a token minted) is read back, by user and since when, as a line with
 * the endpoint and its outcome; a file of a factory edited on the disk reads as a line saying it was made outside Nemia, the definition
 * and the file, and in no user's read; a user who wrote nothing and a window before any write read as none; and a duration that is none is
 * refused, exit 2, naming the flag. Each refusal asserts its exit code and the flag it names, never its sentence.
 */
import { afterAll, test } from 'vitest';
import assert from 'node:assert/strict';
import path from 'node:path';
import { Effect } from 'effect';
import { outsideEditsNoticed, StoreRoot } from 'agent-orchestrator';
import { plantFactory } from 'agent-orchestrator/testing';
import { servedStore, write } from './served.ts';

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

test('a file edited outside Nemia is one line among the writes, naming the definition, the factory and the file, and in no user’s read', async () => {
  const step = path.join(store.root, 'factories', 'team', 'tree', 'workflows', 'dev', 'plan.md');
  const look = () => Effect.runPromise(Effect.provideService(outsideEditsNoticed({ stillAsked: 0 }), StoreRoot, store.root));
  plantFactory(store.root, 'team', JSON.stringify({ volumes: [], instruction: { store: true } }));
  write(step, 'Plan it.\n');
  await look();
  write(step, 'Plan it twice.\n');
  await look();
  const all = await store.nemia(['audit', '--since', '1h']);
  assert.equal(all.code, 0, all.err);
  assert.match(all.out, /Z {2}outside Nemia {2}changed {2}workflows\/dev in team {2}tree\/workflows\/dev\/plan\.md \+1 -1\n/);
  assert.match(all.out, /tokens\.mint/);
  const mine = await store.nemia(['audit', '--user', 'owner', '--since', '1h']);
  assert.doesNotMatch(mine.out, /outside Nemia/);
});

test('REFUSED: a duration that is none exits 2 and names --since', async () => {
  const refused = await store.nemia(['audit', '--since', '3x']);
  assert.equal(refused.code, 2);
  assert.ok(refused.err.includes('--since'), refused.err);
});
