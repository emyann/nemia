/**
 * What the one token of a program factories share may do, through the api, over the programs' controller itself (`programsBeatAt`): it
 * writes in the factories the program serves, each by that factory's own binding; a write in a factory it does not serve is refused, at
 * every access mode and though a RoleBinding there names a program of its name, since a token in no factory is held by none; and one in a
 * factory that has left is refused at once, a watch of it opened before ended with an ERROR. A caller that asks whether it may is answered
 * the same. The write record names it in the factory it wrote in. Each answer is checked by its status and reason, and of its words only
 * the command and the factory it names.
 */
import { PERSON_TOKEN, root } from './harness.ts';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect, Schema } from 'effect';
import { testEngine } from 'agent-runtime/testing';
import { plantFactory, programsBeatAt, testPlace } from 'agent-orchestrator/testing';
import { RoleDoor, StoreRoot, TokenDoor, tokenDoorAt } from 'agent-orchestrator';
import { watchEventOf } from 'objects';
import { appOver, eachTest, engineFor } from './placed.ts';

const stand = eachTest(testPlace);
const standIn = eachTest(testEngine);
const app = eachTest(() => appOver(standIn(), stand()));

const as = (token: string) => ({
  'content-type': 'application/json',
  'sec-fetch-site': 'same-origin',
  origin: 'http://localhost:5173',
  host: '127.0.0.1:8787',
  authorization: `Bearer ${token}`,
});
const PERSON = as(PERSON_TOKEN);

/** The factory `name` declares the shared program `lander`, or none, in its tree. */
const declaring = (name: string, declared: boolean) => {
  const tree = path.join(root, 'factories', name, 'tree');
  fs.mkdirSync(tree, { recursive: true });
  const programs = declared ? { lander: { run: 'node lander.mjs', writes: ['landed'], shared: true } } : {};
  fs.writeFileSync(path.join(tree, 'factory.json'), JSON.stringify({ workflows: [], hires: {}, programs }));
};

/** The factory `name`, in which a RoleBinding gives the program `lander` the ClusterRole `edit`. */
const factory = (name: string, declared = true) => {
  declaring(name, declared);
  plantFactory(root, name, JSON.stringify({ volumes: [], template: { source: root, version: '1.0.0', params: {} } }));
  Effect.runSync(
    Effect.gen(function* () {
      yield* (yield* RoleDoor).bindings.write({
        namespace: name,
        name: 'lander',
        since: '2026-12-30T06:00:00.000Z',
        spec: { roleRef: { kind: 'ClusterRole', name: 'edit' }, subjects: [{ kind: 'Program', name: 'lander' }] },
      });
    }).pipe(Effect.provideService(StoreRoot, root)),
  );
};

const beat = () => programsBeatAt(root, engineFor(standIn()));

/** The token the controller minted for the one task it filed, at work. */
const landerToken = async () => {
  await beat();
  const [task, ...others] = [...new Set(standIn().specs.map((spec) => spec.id ?? ''))];
  assert.ok(task);
  assert.deepEqual(others, [], 'one task serves them all');
  standIn().settle(task, 'working');
  return Effect.runSync(
    Effect.gen(function* () {
      const { tokens } = yield* TokenDoor;
      const kept = yield* tokens.of(task);
      assert.ok(kept);
      return yield* tokens.mint(kept);
    }).pipe(Effect.provide(tokenDoorAt(root))),
  );
};

const noted = (name: string, headers: Record<string, string>, body: string) =>
  app().request(`/api/namespaces/${name}/cards`, { method: 'POST', headers, body: JSON.stringify({ body }) });

const reasonOf = async (res: Response) =>
  ((await res.json()) as { details?: { causes?: { reason?: string }[] } }).details?.causes?.[0]?.reason;

/** What the person reads in the cards of `name`. */
const cardsOf = async (name: string) => (await app().request(`/api/namespaces/${name}/cards`, { headers: PERSON })).text();

const refuses = async (name: string) => {
  const set = await app().request(`/api/factories/${name}/access`, {
    method: 'PUT',
    headers: PERSON,
    body: JSON.stringify({ mode: 'refuse' }),
  });
  assert.equal(set.status, 200, await set.clone().text());
};

test('a shared program writes in each factory it serves, and is refused in one it does not, whose RoleBinding names a program of its name', async () => {
  for (const name of ['mill', 'press']) factory(name);
  factory('yard', false);
  const lander = as(await landerToken());
  for (const name of ['mill', 'press']) {
    const wrote = await noted(name, lander, `a note in ${name}`);
    assert.equal(wrote.ok, true, await wrote.clone().text());
    assert.match(await cardsOf(name), new RegExp(`a note in ${name}`));
  }
  const outside = await noted('yard', lander, 'a note in yard');
  assert.deepEqual([outside.status, await reasonOf(outside)], [403, 'Ungranted']);
  assert.doesNotMatch(await cardsOf('yard'), /a note in yard/);

  const asked = ['mill', 'yard'].map((namespace) => ({ verb: 'create', resource: 'cards', namespace }));
  const review = await app().request('/api/selfsubjectaccessreviews', {
    method: 'POST',
    headers: lander,
    body: JSON.stringify({ apiVersion: 'nemia/v1', kind: 'SelfSubjectAccessReview', spec: { resourceAttributes: asked } }),
  });
  assert.equal(review.status, 200, await review.clone().text());
  const { status } = (await review.json()) as { status: { decisions: { allowed: boolean }[] } };
  assert.deepEqual(
    status.decisions.map((one) => one.allowed),
    [true, false],
  );

  const everywhere = () => app().request('/api/runs', { headers: lander });
  assert.equal((await everywhere()).status, 200, 'a read across the store, at record');
  await refuses('press');
  const refused = await everywhere();
  assert.equal(await reasonOf(refused.clone()), 'Ungranted', 'one factory it serves refuses what no role grants');
  assert.match(await refused.text(), /nemia access press record/, 'the factory at refuse is named, not the first it serves');
});

test('a write of a shared program is recorded under its name in the factory it wrote in, and in none where it does not serve', async () => {
  for (const name of ['acorn', 'birch']) factory(name);
  factory('cedar', false);
  const lander = as(await landerToken());
  for (const name of ['acorn', 'birch', 'cedar']) await noted(name, lander, `a note in ${name}`);
  const res = await app().request('/api/auditevents', { headers: PERSON });
  const { items } = (await res.json()) as { items: { user?: { username: string }; objectRef?: { namespace?: string } }[] };
  const writerIn = (name: string) => items.find((one) => one.objectRef?.namespace === name && one.user?.username.endsWith(':lander'));
  assert.deepEqual(
    ['acorn', 'birch', 'cedar'].map((name) => writerIn(name)?.user?.username),
    ['system:program:acorn:lander', 'system:program:birch:lander', 'system:program:store:lander'],
  );
});

/** The events of a watch as they come, each read by `next`: undefined once the stream has ended. */
const eventsOf = (res: Response) => {
  assert.ok(res.body);
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  const decoded = Schema.decodeUnknownSync(Schema.fromJsonString(watchEventOf(Schema.Unknown)));
  let held = '';
  const next = async () => {
    while (!held.includes('\n\n')) {
      const { done, value } = await reader.read();
      if (done) return undefined;
      held += value;
    }
    const [frame = '', ...rest] = held.split('\n\n');
    held = rest.join('\n\n');
    return decoded(frame.replace(/^data: /, ''));
  };
  return next;
};

test('a factory that leaves is out of the program’s reach at once: its write refused, its watch opened before ended, the others served', async () => {
  for (const name of ['anvil', 'forge']) factory(name);
  const lander = as(await landerToken());
  const watched = await app().request('/api/namespaces/forge/cards?watch=true', { headers: lander });
  assert.equal(watched.status, 200);
  const next = eventsOf(watched);
  let event = await next();
  while (event?.type === 'ADDED') event = await next();
  assert.equal(event?.type, 'BOOKMARK');

  declaring('forge', false);
  await beat();
  await noted('forge', PERSON, 'said after it left');
  const refused = await noted('forge', lander, 'too late');
  assert.deepEqual([refused.status, await reasonOf(refused)], [403, 'Ungranted']);
  assert.doesNotMatch(await cardsOf('forge'), /too late/);
  const last = await next();
  assert.equal(last?.type, 'ERROR', 'nothing written since it left is sent');
  assert.equal((last.object as { code?: number }).code, 403);
  assert.equal(await next(), undefined, 'the watch has ended');
  assert.equal((await noted('anvil', lander, 'still served')).ok, true);
});
