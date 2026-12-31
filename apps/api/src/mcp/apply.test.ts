/**
 * The port's `apply` (apply.ts) on a real store: an object read with `get` and sent back whole, with each request the app's own fetch
 * received for the call. A card sent back unchanged is left alone, a new `from` is written, and one sent without `queued` keeps the one it
 * has; a skill use, whose body is its spec bare, is made and removed; a missing workflow is made; a dry run of each writes nothing; and
 * what is refused is refused with no write sent, or with no request at all. Which write each kind plans is `objects`' test, and what is
 * done with an object its contract's (`apply.contract.ts`), neither restated here.
 */
import { root, userToken } from '../../test/harness.ts';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import path from 'node:path';
import { Effect } from 'effect';
import { testEngine } from 'agent-runtime/testing';
import { keepSteps, plantRun, testPlace } from 'agent-orchestrator/testing';
import { TokenDoor, tokenDoorAt } from 'agent-orchestrator';
import { asListed } from 'objects';
import { askedOver, textOf } from '../../test/general-call.ts';
import { appOver, eachTest } from '../../test/placed.ts';

const stand = eachTest(testPlace);
const standIn = eachTest(testEngine);
const app = eachTest(() => appOver(standIn(), stand()));

/** A token of the person's, minted for this file through the package's token door. */
const personToken = Effect.runSync(
  Effect.gen(function* () {
    return yield* (yield* TokenDoor).standing.mint('apply-laptop', 'owner', 'owner');
  }).pipe(Effect.provide(tokenDoorAt(root))),
);

/** A call of a general tool with that token, and the requests it made of the app. */
const asked = askedOver(app, personToken);

type Called = Awaited<ReturnType<typeof asked>>;

/** An object as the port answers it. */
type Read = { apiVersion: string; kind: string; metadata: Record<string, unknown>; spec: Record<string, unknown>; status?: unknown };

/** The object `get` answers for `resource` `name` in `default`, or undefined where it is not found. */
const read = async (resource: string, name: string) => {
  const { result } = await asked('get', { resource, name, namespace: 'default' });
  return result.isError === true ? undefined : (result.structuredContent as Read);
};

/** The object `get` answers, which is served. */
const served = async (resource: string, name: string) => {
  const object = await read(resource, name);
  assert.ok(object, `${resource}/${name} is served`);
  return object;
};

/** The last line of a call's answer, which says what was done. */
const outcome = ({ result }: Called) => textOf(result).split('\n').at(-1);

/** The object, or the refusal's Status, a call answers beside its text. */
const answeredBy = ({ result }: Called) => result.structuredContent as { metadata?: unknown; reason?: string };

/** The methods of the requests a call made. */
const methods = ({ seen }: Called) => seen.map((r) => r.method);

/** A request to the app with the person's token, which answers with success. */
const send = async (method: string, url: string, body?: unknown) => {
  const res = await app().request(url, {
    method,
    headers: { 'content-type': 'application/json', authorization: `Bearer ${personToken}` },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  assert.ok(res.ok, `${method} ${url}: ${await res.clone().text()}`);
  return (await res.json()) as Read;
};

/** A card filed in `default`, by its name. */
const filed = async (body: string) => String((await send('POST', '/api/namespaces/default/cards', { body })).metadata.name);

/** A run of the store, which a card can be handed. */
const planted = (id: string) =>
  plantRun(
    root,
    id,
    JSON.stringify({
      id,
      place: { kind: 'folder' },
      workspace: root,
      brief: 'A run to hand on',
      workflowDir: path.join(root, 'no-such-workflow'),
      createdAt: '2026-11-11T09:00:00.000Z',
      stepsFiles: keepSteps(root, [{ name: 'build', after: [], body: 'Build it.', workspace: 'folder', harness: 'codex' }]),
      steps: { build: { taskId: null } },
    }),
  );

/** A Workflow of one step working in folders. */
const workflow = (name: string) => ({
  apiVersion: 'nemia/v1',
  kind: 'Workflow',
  metadata: { name },
  spec: { description: 'Tidy it.', nodes: [{ name: 'build', keys: { kind: 'step', place: 'folder' }, body: 'Build it.' }] },
});

/** A use of the skill `name` in `default`. */
const skillUse = (name: string) => ({
  apiVersion: 'nemia/v1',
  kind: 'SkillUse',
  metadata: { name, namespace: 'default' },
  spec: { gets: 'every-run' },
});

test('a card read and sent back is unchanged, by reads alone; with a new from it is configured, and a read after shows it', async () => {
  planted('r-handed');
  const name = await filed('Cache the views.');
  const card = await served('cards', name);
  const same = await asked('apply', { object: card });
  assert.equal(outcome(same), `cards/${name} unchanged`);
  assert.deepEqual(methods(same), ['GET']);
  assert.deepEqual(answeredBy(same).metadata, card.metadata);
  const changed = { object: { ...card, spec: { ...card.spec, from: ['r-handed'] } } };
  const dry = await asked('apply', { ...changed, dryRun: true });
  assert.equal(outcome(dry), `cards/${name} configured (dry run)`);
  assert.deepEqual(await served('cards', name), card, 'a dry run leaves the card as it was');
  const written = await asked('apply', changed);
  assert.equal(outcome(written), `cards/${name} configured`);
  assert.deepEqual(methods(written), ['GET', 'PUT']);
  assert.deepEqual((await served('cards', name)).spec.from, ['r-handed']);
});

test('a queued card sent without queued keeps the time it had', async () => {
  await asked('apply', { object: workflow('queued-on') });
  const name = await filed('Wait your turn.');
  await send('POST', `/api/namespaces/default/cards/${name}/queue?workflow=queued-on`);
  const { queued, ...spec } = (await served('cards', name)).spec;
  assert.equal(typeof queued, 'string');
  const object = { apiVersion: 'nemia/v1', kind: 'Card', metadata: { name }, spec: { ...spec, body: 'Wait your turn, then go.' } };
  const written = await asked('apply', { object, namespace: 'default' });
  assert.equal(outcome(written), `cards/${name} configured`, textOf(written.result));
  const after = await served('cards', name);
  assert.deepEqual([after.spec.queued, after.spec.body], [queued, 'Wait your turn, then go.']);
});

test('a skill use is made through apply and removed through delete; a dry run makes none', async () => {
  await send('PUT', '/api/skills/used', { metadata: {}, spec: { description: 'Is used.', body: 'Use it.' } });
  const uses = async () => {
    const { result } = await asked('get', { resource: 'skilluses', namespace: 'default' });
    return textOf(result);
  };
  const before = await uses();
  const dry = await asked('apply', { object: skillUse('used'), dryRun: true });
  assert.equal(outcome(dry), 'skilluses/used created (dry run)', textOf(dry.result));
  assert.equal(await uses(), before);
  const made = await asked('apply', { object: skillUse('used') });
  assert.equal(outcome(made), 'skilluses/used created', textOf(made.result));
  assert.equal((await served('skilluses', 'used')).spec.gets, 'every-run');
  const dropped = await asked('delete', { resource: 'skilluses', name: 'used', namespace: 'default' });
  assert.equal(dropped.result.isError, undefined, textOf(dropped.result));
  assert.equal(await uses(), before);
});

test('a missing workflow is made in default, where a read finds it; a dry run makes none', async () => {
  const dry = await asked('apply', { object: workflow('tidy'), dryRun: true });
  assert.equal(outcome(dry), 'workflows/tidy created (dry run)', textOf(dry.result));
  assert.equal(await read('workflows', 'tidy'), undefined);
  const made = await asked('apply', { object: workflow('tidy') });
  assert.equal(outcome(made), 'workflows/tidy created', textOf(made.result));
  assert.equal(outcome(await asked('apply', { object: await served('workflows', 'tidy') })), 'workflows/tidy unchanged');
});

test("REFUSED, with no write sent: a list's copy, a missing card, naming inbox_add, and a changed run", async () => {
  planted('r-kept');
  await asked('apply', { object: workflow('listed') });
  const copy = asListed(await served('workflows', 'listed'));
  const card = { apiVersion: 'nemia/v1', kind: 'Card', metadata: { name: 'no-such-card' }, spec: { body: 'An idea.' } };
  const run = { apiVersion: 'nemia/v1', kind: 'Run', metadata: { name: 'r-kept' }, spec: { brief: 'Another brief' } };
  const [partial, missing, changed] = [
    await asked('apply', { object: copy }),
    await asked('apply', { object: card }),
    await asked('apply', { object: run }),
  ];
  for (const one of [partial, missing, changed]) {
    assert.equal(one.result.isError, true, textOf(one.result));
    assert.deepEqual(methods(one), ['GET']);
  }
  assert.ok(textOf(missing.result).includes('inbox_add'), 'it names the tool that files a card');
});

test('REFUSED, with no request: a call that spreads the object, a switch that is no boolean, a key it does not take, no object', async () => {
  for (const args of [
    { resource: 'workflows', name: 'tidy', spec: workflow('tidy').spec },
    { object: workflow('tidy'), dryRun: 'yes' },
    { object: workflow('tidy'), noTrust: 'yes' },
    { object: workflow('tidy'), resource: 'workflows' },
    { object: 'kind: Workflow' },
    { object: { ...workflow('tidy'), kind: 'Pod' } },
    {},
  ]) {
    const { result, seen } = await asked('apply', args);
    assert.equal(result.isError, true, JSON.stringify(args));
    assert.deepEqual(seen, []);
  }
});

test('REFUSED: a Secret, whose value a session would carry: no write is sent, and what was given is not said back', async () => {
  const object = { apiVersion: 'nemia/v1', kind: 'Secret', metadata: { name: 'github' }, spec: { token: 'marker-91d2' } };
  const { result, seen } = await asked('apply', { object, namespace: 'default' });
  assert.equal(result.isError, true);
  assert.ok(seen.every(({ method }) => method === 'GET'));
  assert.equal(JSON.stringify(result).includes('marker-91d2'), false);
});

test("REFUSED: a caller whose role reads alone gets the api's refusal of the write, and nothing is made", async () => {
  const reader = askedOver(app, userToken('apply-reader', 'reader', 'view'));
  const { result, seen } = await reader('apply', { object: workflow('unmade') });
  assert.equal(result.isError, true, textOf(result));
  assert.equal(answeredBy({ result, seen }).reason, 'Forbidden');
  assert.deepEqual(
    seen.map((r) => r.method),
    ['GET', 'PUT'],
  );
  assert.equal(await read('workflows', 'unmade'), undefined);
});
