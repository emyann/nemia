/**
 * Every write the api takes is recorded once at its door, past the caller gate, and read back by who made it and since when (`GET
 * /api/auditevents`): two users and one step's session write, and a read of one user's writes since a time answers theirs alone, newest
 * first, with the take-back of a retry and none for a label; a write the roles refuse is recorded as a failure; a request with no token
 * on an open route is the anonymous user; a file sent to an upload link is recorded as whoever asked for the link, its secret nowhere;
 * the words given with a write are kept on one line and cut, and nothing else of a body is; a preview is not recorded; a take-back is
 * said as one; a read is never recorded; and the read is the owner's, a user bound to view refused it. A workflow's file edited on the
 * disk is one entry, made outside Nemia and naming nobody; the same change sent to the api is its request's entry alone.
 *
 * On the stand-ins: the runtime's test engine, its task `t-audit` at work so the session's token is live, and the test place, under the
 * run record this file seeds.
 */
import { NO_TOKEN, root, userToken, PERSON_TOKEN } from './harness.ts';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { testEngine } from 'agent-runtime/testing';
import { definitionsIndexed, keepSteps, plantFactory, plantRun, testPlace } from 'agent-orchestrator/testing';
import { outsideEditsNoticed, RoleDoor, StoreRoot, TokenDoor, tokenDoorAt } from 'agent-orchestrator';
import { isOutsideEdit, type AuditEvent, type AuditEventList, type Workflow } from 'objects';
import { appOver, beforeEachTest, eachTest, engineFor, runOver } from './placed.ts';

const stand = eachTest(testPlace);
const standIn = eachTest(testEngine);
const app = eachTest(() => appOver(standIn(), stand()));
const runWith = runOver(() => stand().layer);

const R = 'r-audit';
beforeEachTest(() => {
  Effect.runSync(engineFor(standIn()).file({ id: 't-audit', brief: 'Do it.', cwd: '/code/app', harness: 'claude' }));
  standIn().settle('t-audit', 'working');
});
plantRun(
  root,
  R,
  JSON.stringify({
    id: R,
    repo: '/code/app',
    workspace: '/code/app',
    baseRef: 'abc123',
    branch: 'main',
    isolate: true,
    brief: 'Be recorded',
    workflowDir: path.join(root, 'no-such-workflow'),
    createdAt: '2026-09-14T06:00:00.000Z',
    stepsFiles: keepSteps(root, [{ name: 'implement', after: [], body: 'implement it.' }]),
    steps: { implement: { taskId: 't-audit' } },
  }),
);

const BOARD = {
  'content-type': 'application/json',
  'sec-fetch-site': 'same-origin',
  origin: 'http://localhost:5173',
  host: '127.0.0.1:8787',
};

const ALICE = userToken('audit-alice', 'alice', 'admin');
const BOB = userToken('audit-bob', 'bob', 'edit');
const VIEWER = userToken('audit-viewer', 'viewer', 'view');
const STEP = Effect.runSync(
  Effect.gen(function* () {
    return yield* (yield* TokenDoor).tokens.mint({
      agent: 'implementer',
      holds: 'agent',
      factory: 'default',
      run: R,
      workflow: 'build',
      step: 'implement',
      attempt: 1,
      task: 't-audit',
    });
  }).pipe(Effect.provide(tokenDoorAt(root))),
);

const send = (method: string, url: string, bearer: string | null, body?: unknown) =>
  app().request(url, {
    method,
    headers: { ...BOARD, ...(bearer === null ? NO_TOKEN : { authorization: `Bearer ${bearer}` }) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

const RUN = `/api/namespaces/default/runs/${R}`;
const label = (bearer: string, value: string) => send('POST', `${RUN}/labels`, bearer, { labels: [`audit=${value}`], overwrite: true });
const retry = (bearer: string) => send('POST', `${RUN}/steps/implement/retry`, bearer, {});

/** Every entry the record answers for `query`: the writes, and the edits made outside Nemia. */
const entries = async (query: string, bearer: string = PERSON_TOKEN) => {
  const res = await send('GET', `/api/auditevents?${query}`, bearer);
  assert.equal(res.status, 200);
  return ((await res.json()) as AuditEventList).items;
};

/** The writes the record answers for `query`. */
const read = async (query: string, bearer: string = PERSON_TOKEN) =>
  (await entries(query, bearer)).filter((entry): entry is AuditEvent => !isOutsideEdit(entry));

test('a read of one user’s writes since a time answers theirs alone, newest first, each with who, what and its take-back', async () => {
  await label(BOB, 'before');
  const since = new Date().toISOString();
  await send('POST', `${RUN}/steps/implement/say`, STEP, { words: 'hello' });
  const first = await label(ALICE, 'after');
  await label(BOB, 'after');
  await send('GET', `${RUN}/labels`, ALICE);
  standIn().settle('t-audit', 'failed', { exitCode: 1 });
  const second = await retry(ALICE);
  assert.deepEqual([first.status, second.status], [200, 202], await second.text());

  const mine = await read(`user=alice&since=${encodeURIComponent(since)}`);
  assert.equal(mine.length, 2);
  assert.ok(mine.every((e) => e.user.username === 'alice' && e.actor?.token === 'audit-alice'));
  const [newest, oldest] = [mine[0], mine[1]];
  assert.equal(oldest?.endpoint, 'runs.labels');
  assert.equal(newest?.endpoint, 'runs.retry');
  assert.equal(newest?.verb, 'create');
  assert.equal(newest?.objectRef?.resource, 'runs');
  assert.equal(newest?.objectRef?.name, R);
  assert.equal(newest?.objectRef?.step, 'implement');
  assert.equal(newest?.responseStatus.status, 'Success');
  assert.equal(newest?.takeBack?.command, `nemia retry ${R} implement --off`);
  assert.equal(oldest?.takeBack, undefined);

  const everyone = await read(`since=${encodeURIComponent(since)}`);
  assert.equal(everyone.filter((e) => e.user.username === 'bob').length, 1);
  assert.equal(everyone.filter((e) => e.actor?.kind === 'agent' && e.actor.step === 'implement').length, 1);
  assert.equal(everyone.filter((e) => e.verb === 'get').length, 0);
});

test('the words given with a write are in its entry, on one line and cut, and nothing else of any body is kept', async () => {
  const SECRET = 'sk-never-kept';
  const since = new Date().toISOString();
  await send('POST', '/api/pause', PERSON_TOKEN, { why: 'the disk\n  is full', by: SECRET });
  await send('DELETE', '/api/pause', PERSON_TOKEN);
  await send('POST', `${RUN}/hold`, ALICE, { why: 'w'.repeat(400), by: SECRET });
  await send('DELETE', `${RUN}/hold`, ALICE);
  await send('POST', '/api/pairings/p-1/claim', null, { secret: SECRET, message: SECRET, why: SECRET });
  await send('POST', `${RUN}/labels`, ALICE, { labels: ['audit=words'], overwrite: true, message: SECRET });
  await send('POST', `${RUN}/steps/implement/retry`, ALICE, { message: 7 });
  await send('POST', `${RUN}/steps/implement/approve`, ALICE, { message: 'Good, land it.', answers: SECRET });
  await send('POST', '/api/namespaces/default/cards/no-such-card/start', ALICE, { brief: 'Only the first half.', repo: SECRET });
  await send('POST', '/api/namespaces/default/proposals/no-such-proposal/decline', ALICE, { message: 'Not now.', by: SECRET });

  const kept = await read(`since=${encodeURIComponent(since)}`);
  const said = (endpoint: string) => kept.filter((e) => e.endpoint === endpoint).map((e) => e.words);
  assert.deepEqual(said('server.pause'), ['the disk is full']);
  assert.deepEqual(said('runs.hold'), [`${'w'.repeat(299)}…`]);
  assert.deepEqual(said('runs.approve'), ['Good, land it.'], 'kept though the approval was refused');
  assert.deepEqual(said('cards.start'), ['Only the first half.']);
  assert.deepEqual(said('proposals.decline'), ['Not now.']);
  for (const none of ['server.resume', 'runs.unhold', 'pairings.claim', 'runs.labels', 'runs.retry'])
    assert.deepEqual(said(none), [undefined], none);
  assert.ok(!JSON.stringify(kept).includes(SECRET), 'no other key of a body is in the record');
});

test('a preview writes nothing and is not recorded, by its query or its body; a write that takes no preview is, whatever its query says', async () => {
  const since = new Date().toISOString();
  const previewed = await send('PUT', '/api/clusterroles/look?dryRun=All', PERSON_TOKEN, { rules: [] });
  assert.equal(previewed.status, 200, await previewed.text());
  await send('POST', `${RUN}/prune`, PERSON_TOKEN, { preview: true });
  await send('POST', '/api/skills/no-such-skill/update', PERSON_TOKEN, { dryRun: true });
  await send('POST', `${RUN}/prune`, PERSON_TOKEN, { preview: false });
  await send('POST', `${RUN}/labels?dryRun=All`, PERSON_TOKEN, { labels: ['audit=real'], overwrite: true });
  const kept = await read(`since=${encodeURIComponent(since)}`);
  assert.deepEqual(kept.map((e) => e.endpoint).sort(), ['runs.labels', 'runs.prune']);
});

test('an entry names the factory its path names, and says a write that takes an earlier one back', async () => {
  const since = new Date().toISOString();
  await send('POST', '/api/factories/no-such-factory/upgrade', PERSON_TOKEN, {});
  await send('POST', `${RUN}/refresh`, PERSON_TOKEN, { base: true, off: true });
  await send('POST', `${RUN}/refresh`, PERSON_TOKEN, { base: true });
  await send('POST', `${RUN}/steps/implement/approve`, PERSON_TOKEN, { off: true });
  const kept = [...(await read(`since=${encodeURIComponent(since)}`))].reverse();
  assert.deepEqual(
    kept.map((e) => [e.endpoint, e.objectRef?.name, e.takesBack]),
    [
      ['factories.upgrade', 'no-such-factory', undefined],
      ['runs.refresh', R, true],
      ['runs.refresh', R, undefined],
      ['runs.approve', R, true],
    ],
  );
});

test('a write the roles refuse is recorded once, as a failure with its status', async () => {
  const refused = await label(VIEWER, 'no');
  assert.equal(refused.status, 403);
  const kept = await read('user=viewer');
  assert.equal(kept.length, 1);
  assert.equal(kept[0]?.responseStatus.code, 403);
  assert.equal(kept[0]?.responseStatus.status, 'Failure');
});

test('a request with no token on an open route is recorded as the anonymous user, with no actor', async () => {
  await send('POST', '/api/pairings', null, { name: 'a phone' });
  const kept = await read('user=system%3Aanonymous');
  assert.ok(kept.length >= 1);
  assert.equal(kept[0]?.actor, undefined);
  assert.deepEqual(kept[0]?.user.groups, ['system:unauthenticated']);
});

/** A file sent with no token to the upload link `bearer` is answered: the link's secret. */
const uploadedByLink = async (bearer: string) => {
  const asked = await send('POST', '/api/namespaces/default/files/link', bearer, {});
  assert.equal(asked.status, 200, await asked.clone().text());
  const { pathname, search, searchParams } = new URL(((await asked.json()) as { url: string }).url);
  const form = new FormData();
  form.append('file', new Blob(['a']), 'a.txt');
  const encoded = new Response(form);
  const sent = await app().request(`${pathname}${search}`, {
    method: 'POST',
    headers: { ...NO_TOKEN, 'content-type': encoded.headers.get('content-type') ?? '' },
    body: new Uint8Array(await encoded.arrayBuffer()),
  });
  assert.equal(sent.status, 201, await sent.clone().text());
  return searchParams.get('link') ?? '';
};

test('a file sent to an upload link is recorded once, as the user or the agent who asked for the link, and no entry holds its secret', async () => {
  Effect.runSync(
    Effect.gen(function* () {
      yield* (yield* RoleDoor).bindings.write({
        namespace: 'default',
        name: 'implementer',
        since: '2026-09-14T06:00:00.000Z',
        spec: { roleRef: { kind: 'ClusterRole', name: 'edit' }, subjects: [{ kind: 'Agent', name: 'implementer' }] },
      });
    }).pipe(Effect.provideService(StoreRoot, root)),
  );
  const since = encodeURIComponent(new Date().toISOString());
  const secrets = [await uploadedByLink(BOB), await uploadedByLink(STEP)];
  const entries = await read(`since=${since}`);
  const uploads = entries.filter((e) => e.endpoint === 'files.upload');
  assert.equal(uploads.length, 2);
  const [byAgent, byUser] = uploads;
  assert.deepEqual([byUser?.user.username, byUser?.actor?.token], ['bob', 'audit-bob']);
  assert.deepEqual([byAgent?.actor?.kind, byAgent?.actor?.run, byAgent?.actor?.step], ['agent', R, 'implement']);
  for (const secret of secrets) assert.ok(secret !== '' && !JSON.stringify(entries).includes(secret));
});

test('the draft of a file’s spec, a POST that writes nothing, is not recorded; the chat’s read mark, a write, is', async () => {
  const since = `since=${encodeURIComponent(new Date().toISOString())}`;
  await send('POST', '/api/namespaces/default/skills/read', PERSON_TOKEN, {
    files: [{ path: 'SKILL.md', text: '---\nname: a\ndescription: b\n---\nx\n' }],
  });
  assert.equal((await read(since)).length, 0, 'a read sent by POST adds no entry');
  await send('POST', '/api/nemia/chat/read', PERSON_TOKEN, { event: 'none' });
  assert.equal((await read(since)).length, 1, 'a write the verb calls create adds one');
});

test('REFUSED 403: the record is the owner’s to read, a user bound to view is refused it', async () => {
  const res = await send('GET', '/api/auditevents', VIEWER);
  assert.equal(res.status, 403);
});

/** A factory `name` with a workflow `dev` of one step, planted, and looked at once: the step's file. */
const factoryWithDev = async (name: string) => {
  const tree = path.join(root, 'factories', name, 'tree');
  const file = path.join(tree, 'workflows', 'dev', 'plan.md');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.mkdirSync(path.join(root, 'audited-repo'), { recursive: true });
  fs.writeFileSync(path.join(tree, 'factory.json'), JSON.stringify({ workflows: ['dev'], hires: {} }));
  fs.writeFileSync(path.join(tree, 'workflows', 'dev', 'WORKFLOW.md'), '---\ndescription: Plan.\n---\n# dev\n');
  fs.writeFileSync(file, '---\nkind: step\nplace: folder\nbudget: 5\n---\nPlan the change.\n');
  plantFactory(
    root,
    name,
    JSON.stringify({
      volumes: [{ path: path.join(root, 'audited-repo'), readOnly: false }],
      template: { source: '/t/team', version: '0.1.0', params: {} },
    }),
  );
  await look();
  return file;
};

/** One look at every factory's files, as the daemon's loop looks: how many edits made outside Nemia it recorded. */
const look = () => runWith(engineFor(standIn()), outsideEditsNoticed({ stillAsked: 0 }));

test('a workflow’s file edited on the disk is one entry: the factory, the workflow, the file and what changed in it, made outside Nemia and by nobody named', async () => {
  const file = await factoryWithDev('edited');
  const since = `since=${encodeURIComponent(new Date().toISOString())}`;
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('budget: 5', 'budget: 9'));
  await look();
  const kept = await entries(since);
  assert.equal(kept.length, 1);
  const [edit] = kept.filter(isOutsideEdit);
  assert.equal(edit?.origin, 'outside');
  assert.deepEqual(edit?.objectRef, { resource: 'workflows', name: 'dev', namespace: 'edited' });
  const [changed] = edit?.files ?? [];
  assert.deepEqual(
    [edit?.files.length, changed?.path, changed?.change, changed?.added, changed?.removed],
    [1, 'tree/workflows/dev/plan.md', 'changed', 1, 1],
  );
  assert.ok(changed?.diff?.split('\n').includes('+budget: 9'), changed?.diff);
  assert.ok(edit !== undefined && !('user' in edit) && !('actor' in edit));
  assert.match(fs.readFileSync(file, 'utf8'), /budget: 9/, 'the edit stands');
  await look();
  assert.equal((await entries(since)).length, 1, 'a second look adds none');
});

test('the same change sent to the api is the entry of its request, and no edit made outside Nemia', async () => {
  const file = await factoryWithDev('sent');
  await definitionsIndexed(root);
  const since = `since=${encodeURIComponent(new Date().toISOString())}`;
  const url = '/api/namespaces/sent/workflows/dev';
  const served = (await (await send('GET', url, PERSON_TOKEN)).json()) as Workflow;
  const put = await send('PUT', url, PERSON_TOKEN, {
    metadata: { resourceVersion: served.metadata.resourceVersion },
    spec: JSON.parse(JSON.stringify(served.spec).replace('"budget":5', '"budget":9')),
  });
  assert.equal(put.status, 200, await put.clone().text());
  assert.match(fs.readFileSync(file, 'utf8'), /budget: 9/, 'the change is written');
  await look();
  const kept = await entries(since);
  assert.deepEqual([kept.length, kept.filter(isOutsideEdit).length], [1, 0]);
});
