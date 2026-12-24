/**
 * The cards group served (src/objects): a page walked by `continue` answers each card once, in name order, its `remainingItemCount`
 * counting down, and refuses a limit or a token that is not one; the namespaces are the cards' factories, `default` those that name none;
 * `labelSelector` and its retired spelling select alike. The guard before every write is `test/guarded.test.ts`'s.
 */
import { root } from '../../test/harness.ts';
import {
  cardText,
  dropFactory,
  dropMarker,
  dropRun,
  keepSteps,
  plantFactory,
  plantCard,
  plantMarker,
  plantRun,
  dropCard,
} from 'agent-orchestrator/testing';
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { CARD_NAME_MOST, TABLE_ACCEPT, type Card, type CardList, type CardResent, type RunResent, type Table } from 'objects';
import { app } from '../app.ts';

const inbox = path.join(root, 'inbox');

/** A card filed by hand, as `nemia inbox add` writes one: its factory and its labels in its front matter where given. */
const card = (name: string, keys: { factory?: string; team?: string } = {}) => {
  fs.mkdirSync(inbox, { recursive: true });
  const front = [...(keys.factory ? [`factory: ${keys.factory}`] : []), ...(keys.team ? [`labels: { team: ${keys.team} }`] : [])];
  fs.writeFileSync(path.join(inbox, `${name}.md`), front.length ? `---\n${front.join('\n')}\n---\nDo ${name}.\n` : `Do ${name}.\n`);
};

for (const name of ['c-1', 'c-2', 'c-3', 'c-4', 'c-5']) card(name, { team: name === 'c-2' || name === 'c-4' ? 'core' : 'infra' });
card('f-a', { factory: 'a' });

const list = async (url: string) => {
  const res = await app.request(url);
  return { status: res.status, body: (await res.json()) as typeof CardList.Type };
};

test('?limit=2 walked by continue answers each card once in name order, remainingItemCount 3, 1, 0, no continue on the last', async () => {
  const seen: string[] = [];
  const remaining: Array<number | undefined> = [];
  let next: string | undefined;
  let pages = 0;
  do {
    const { status, body } = await list(`/api/namespaces/default/cards?limit=2${next ? `&continue=${encodeURIComponent(next)}` : ''}`);
    assert.equal(status, 200);
    assert.equal(body.kind, 'CardList');
    seen.push(...body.items.map((c) => c.metadata.name));
    remaining.push(body.metadata.remainingItemCount);
    next = body.metadata.continue;
    pages++;
  } while (next && pages < 10);
  assert.deepEqual(seen, ['c-1', 'c-2', 'c-3', 'c-4', 'c-5']);
  assert.deepEqual(remaining, [3, 1, 0]);
});

test('a limit that is no whole number from 1, and a continue that is no token, are 422', async () => {
  for (const query of ['limit=0', 'limit=x', 'continue=not-a-token']) {
    const res = await app.request(`/api/cards?${query}`);
    assert.equal(res.status, 422, query);
    assert.equal(typeof ((await res.json()) as { message: unknown }).message, 'string', `${query} says why in \`error\``);
  }
});

test("/api/cards lists every card, /api/namespaces/default/cards those of no factory, and a card read in another's namespace is 404", async () => {
  assert.deepEqual(
    (await list('/api/cards')).body.items.map((c) => c.metadata.name),
    ['c-1', 'c-2', 'c-3', 'c-4', 'c-5', 'f-a'],
  );
  assert.ok(!(await list('/api/namespaces/default/cards')).body.items.some((c) => c.metadata.name === 'f-a'));
  const got = await app.request('/api/namespaces/a/cards/f-a');
  assert.equal(got.status, 200);
  const object = (await got.json()) as typeof Card.Type;
  assert.equal(object.kind, 'Card');
  assert.equal(object.metadata.namespace, 'a');
  assert.equal((await app.request('/api/namespaces/b/cards/f-a')).status, 404);
  assert.equal((await app.request('/api/namespaces/default/cards/no-such-card')).status, 404);
});

describe('a card is read, labelled and removed by its name, however long the name is', () => {
  const headers = { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' };
  for (const length of [111, CARD_NAME_MOST])
    test(`${length} characters`, async (t) => {
      const name = 'n'.repeat(length);
      const at = `/api/namespaces/default/cards/${name}`;
      plantCard(root, name, 'A long name.\n');
      t.onTestFinished(() => void dropCard(root, name));
      const read = await app.request(at);
      assert.equal(read.status, 200);
      assert.equal(((await read.json()) as Card).metadata.name, name);
      const labelled = await app.request(`${at}/labels`, { method: 'POST', headers, body: JSON.stringify({ labels: ['team=core'] }) });
      assert.equal(labelled.status, 200, await labelled.clone().text());
      const removed = await app.request(at, { method: 'DELETE', headers, body: '{}' });
      assert.equal(removed.status, 200);
      assert.equal(cardText(root, name), null);
    });
});

test('?orderBy= sorts a page, ?search= keeps the cards whose title or name hold its words, and each is in the list a client is answered', async () => {
  const byName = await list('/api/namespaces/default/cards?orderBy=metadata.name%20desc&limit=2');
  assert.deepEqual(
    byName.body.items.map((c) => c.metadata.name),
    ['c-5', 'c-4'],
  );
  const found = await list('/api/namespaces/default/cards?search=DO%20c-3');
  assert.deepEqual(
    found.body.items.map((c) => c.metadata.name),
    ['c-3'],
  );
  assert.equal(found.body.metadata.counts.notStarted, 1, 'counted over the cards the words keep');
});

test('REFUSED: an orderBy, a search-less phase or a field selector term a card list does not take is 422', async () => {
  for (const query of ['orderBy=title', 'fieldSelector=status.phase%3Dnope', 'orderBy=metadata.name,metadata.creationTimestamp']) {
    assert.equal((await app.request(`/api/cards?${query}`)).status, 422, query);
  }
});

test('?labelSelector= and the retired ?selector= select the same cards, and a malformed one is 422', async () => {
  const by = (await list('/api/cards?labelSelector=team%3Dcore')).body.items.map((c) => c.metadata.name);
  assert.deepEqual(by, ['c-2', 'c-4']);
  assert.deepEqual(
    (await list('/api/cards?selector=team%3Dcore')).body.items.map((c) => c.metadata.name),
    by,
  );
  assert.equal((await app.request('/api/cards?labelSelector=team%20in%20(core')).status, 422);
});

test('a card filed, labelled, queued, taken off and dropped through the verbs is the object read after each', async () => {
  const headers = { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' };
  const filed = await app.request('/api/namespaces/default/cards', {
    method: 'POST',
    headers,
    body: JSON.stringify({ body: 'A new one' }),
  });
  assert.equal(filed.status, 201);
  const made = (await filed.json()) as typeof Card.Type;
  assert.equal(made.kind, 'Card');
  const at = `/api/namespaces/default/cards/${made.metadata.name}`;
  const labelled = await app.request(`${at}/labels`, { method: 'POST', headers, body: JSON.stringify({ labels: ['team=core'] }) });
  assert.equal(labelled.status, 200);
  assert.equal(((await labelled.json()) as { kind: string }).kind, 'Card');
  const unqueued = await app.request(`${at}/unqueue`, { method: 'POST', headers, body: '{}' });
  assert.equal(unqueued.status, 200);
  const dropped = await app.request(at, { method: 'DELETE', headers, body: '{}' });
  assert.equal(dropped.status, 200);
  assert.equal((await app.request(at)).status, 404, 'gone once dropped');
});

test('a stray file of the same name as a card is passed over: the card is read and pressed by its verbs, never answered 404', async (t) => {
  card('z-notes');
  fs.writeFileSync(path.join(inbox, 'z-notes'), 'a stray file, no card\n');
  t.onTestFinished(() => {
    fs.rmSync(path.join(inbox, 'z-notes'), { force: true });
    dropCard(root, 'z-notes');
  });
  const at = '/api/namespaces/default/cards/z-notes';
  const read = await app.request(at);
  assert.equal(read.status, 200);
  assert.equal(((await read.json()) as typeof Card.Type).metadata.name, 'z-notes');
  const headers = { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' };
  const labelled = await app.request(`${at}/labels`, { method: 'POST', headers, body: JSON.stringify({ labels: ['team=core'] }) });
  assert.equal(labelled.status, 200);
});

test('GET /api/cards/:name finds a card in its factory, its file as written in status.source; a list carries no source', async () => {
  const got = await app.request('/api/cards/f-a');
  assert.equal(got.status, 200);
  const object = (await got.json()) as typeof Card.Type;
  assert.equal(object.metadata.namespace, 'a');
  assert.equal(object.status.source, cardText(root, 'f-a') ?? '');
  const inNamespace = (await (await app.request('/api/namespaces/a/cards/f-a')).json()) as typeof Card.Type;
  assert.equal(inNamespace.status.source, object.status.source, 'a read in its namespace carries it too');
  assert.equal((await app.request('/api/cards/no-such-card')).status, 404);
  for (const url of ['/api/cards', '/api/namespaces/default/cards'])
    for (const item of (await list(url)).body.items) {
      assert.equal('source' in item.status, false, `${url}: ${item.metadata.name}`);
      assert.equal('body' in item.spec, false, `${url}: ${item.metadata.name}`);
    }
});

test('PUT a card whole: spec.from set and answered; REFUSED: a stale resourceVersion and a started card are 409, the file as it was', async (t) => {
  const headers = { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' };
  const runs = path.join(root, 'runs');
  fs.mkdirSync(runs, { recursive: true });
  const run = (id: string, from?: string) =>
    plantRun(
      root,
      id,
      JSON.stringify({
        id,
        repo: '/code/app',
        workspace: '/code/app',
        baseRef: 'abc123',
        branch: 'main',
        isolate: true,
        brief: 'A brief',
        workflowDir: '/code/app/workflows',
        createdAt: '2026-11-05T00:00:00.000Z',
        stepsFiles: keepSteps(root, [{ name: 'implement', after: [], body: 'Implement it.' }]),
        steps: { implement: { taskId: null } },
        ...(from !== undefined ? { from: { inbox: from } } : {}),
      }),
    );
  card('w-1');
  card('w-started');
  run('ctx-a1');
  run('started-b2', 'w-started');
  t.onTestFinished(() => {
    for (const name of ['w-1', 'w-started']) dropCard(root, name);
    for (const id of ['ctx-a1', 'started-b2']) dropRun(root, id);
  });
  const at = '/api/namespaces/default/cards/w-1';
  const read = (await (await app.request(at)).json()) as typeof Card.Type;
  const put = (url: string, body: unknown) => app.request(url, { method: 'PUT', headers, body: JSON.stringify(body) });

  const written = await put(at, { metadata: { resourceVersion: read.metadata.resourceVersion }, spec: { ...read.spec, from: ['ctx-a1'] } });
  assert.equal(written.status, 200);
  const after = (await written.json()) as typeof Card.Type;
  assert.deepEqual(after.spec.from, ['ctx-a1']);
  assert.notEqual(after.metadata.resourceVersion, read.metadata.resourceVersion);
  assert.equal(after.status.source, cardText(root, 'w-1') ?? '');
  assert.match(after.status.source ?? '', /^from: ctx-a1$/m);

  const now = cardText(root, 'w-1') ?? '';
  const stale = await put(at, { metadata: { resourceVersion: read.metadata.resourceVersion }, spec: { ...read.spec } });
  assert.equal(stale.status, 409);
  assert.equal(cardText(root, 'w-1') ?? '', now, 'a stale write writes nothing');

  const startedAt = '/api/namespaces/default/cards/w-started';
  const before = cardText(root, 'w-started') ?? '';
  const started = await put(startedAt, { metadata: {}, spec: { body: 'Do it otherwise.' } });
  assert.equal(started.status, 409);
  assert.equal(cardText(root, 'w-started') ?? '', before, 'a started card keeps its file');
});

test('PUT a card with ?dryRun=All answers the Card as it would read and writes nothing; a stale version is the same 409', async (t) => {
  const headers = { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' };
  fs.mkdirSync(path.join(root, 'runs'), { recursive: true });
  plantRun(
    root,
    'ctx-d1',
    JSON.stringify({
      id: 'ctx-d1',
      repo: '/code/app',
      workspace: '/code/app',
      baseRef: 'abc123',
      branch: 'main',
      isolate: true,
      brief: 'A brief',
      workflowDir: '/code/app/workflows',
      createdAt: '2026-11-05T00:00:00.000Z',
      stepsFiles: keepSteps(root, [{ name: 'implement', after: [], body: 'Implement it.' }]),
      steps: { implement: { taskId: null } },
    }),
  );
  fs.mkdirSync(inbox, { recursive: true });
  fs.writeFileSync(path.join(inbox, 'd-1.md'), '---\ngate: design\nlabels: { team: infra }\n---\nDo d-1.\n');
  t.onTestFinished(() => {
    dropCard(root, 'd-1');
    dropRun(root, 'ctx-d1');
  });
  const at = '/api/namespaces/default/cards/d-1?dryRun=All';
  const read = (await (await app.request('/api/namespaces/default/cards/d-1')).json()) as typeof Card.Type;
  const put = (url: string, body: unknown) => app.request(url, { method: 'PUT', headers, body: JSON.stringify(body) });
  const before = cardText(root, 'd-1') ?? '';

  const dry = await put(at, {
    metadata: { resourceVersion: read.metadata.resourceVersion, labels: { team: 'core' } },
    spec: { ...read.spec, from: ['ctx-d1'], gate: undefined },
  });
  assert.equal(dry.status, 200);
  const would = (await dry.json()) as typeof Card.Type;
  assert.deepEqual(would.spec.from, ['ctx-d1']);
  assert.equal(would.spec.gate, undefined, 'the gate taken off reads off');
  assert.deepEqual(would.metadata.labels, { team: 'core' });
  assert.match(would.status.source ?? '', /^from: ctx-d1$/m);
  assert.equal(would.metadata.resourceVersion, read.metadata.resourceVersion);
  assert.equal(cardText(root, 'd-1') ?? '', before, 'a dry run writes nothing');

  const real = await put('/api/namespaces/default/cards/d-1', {
    metadata: { resourceVersion: read.metadata.resourceVersion },
    spec: { ...read.spec, from: ['ctx-d1'] },
  });
  assert.equal(real.status, 200);
  const now = cardText(root, 'd-1') ?? '';
  const staleBody = { metadata: { resourceVersion: read.metadata.resourceVersion }, spec: { ...read.spec } };
  const staleDry = await put(at, staleBody);
  const stale = await put('/api/namespaces/default/cards/d-1', staleBody);
  assert.equal(staleDry.status, 409);
  assert.equal(stale.status, 409);
  assert.deepEqual(((await staleDry.json()) as { details?: unknown }).details, ((await stale.json()) as { details?: unknown }).details);
  assert.equal(cardText(root, 'd-1') ?? '', now, 'a stale dry run writes nothing');
});

test("a card filed from runs that disagree on a label says the key it left out, each run with its value, on the filing's answer alone", async (t) => {
  const headers = { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' };
  const runs = path.join(root, 'runs');
  fs.mkdirSync(runs, { recursive: true });
  const run = (id: string, team: string) => {
    plantRun(
      root,
      id,
      JSON.stringify({
        id,
        repo: '/code/app',
        workspace: '/code/app',
        baseRef: 'abc123',
        branch: 'main',
        isolate: true,
        brief: 'A brief',
        workflowDir: '/code/app/workflows',
        createdAt: '2026-11-05T00:00:00.000Z',
        stepsFiles: keepSteps(root, [{ name: 'implement', after: [], body: 'Implement it.' }]),
        steps: { implement: { taskId: null } },
      }),
    );
    plantMarker(root, id, 'labels', JSON.stringify({ team, area: 'inbox' }));
  };
  run('left-a1', 'core');
  run('left-b2', 'infra');
  const filedAs: string[] = [];
  t.onTestFinished(() => {
    for (const name of filedAs) dropCard(root, name);
    for (const id of ['left-a1', 'left-b2'])
      for (const end of ['json', 'labels']) fs.rmSync(path.join(runs, `${id}.${end}`), { force: true });
  });
  const file = (body: string) => app.request('/api/namespaces/default/cards', { method: 'POST', headers, body: JSON.stringify({ body }) });

  const filed = await file('---\nfrom: left-a1, left-b2\n---\nShow the flag\n');
  assert.equal(filed.status, 201, await filed.clone().text());
  const made = (await filed.json()) as Card;
  filedAs.push(made.metadata.name);
  assert.deepEqual(made.metadata.labels, { area: 'inbox' }, 'what its from: runs agree on');
  assert.deepEqual(made.status.labelsLeftOut, [
    {
      key: 'team',
      values: [
        { run: 'left-a1', value: 'core' },
        { run: 'left-b2', value: 'infra' },
      ],
    },
  ]);
  const read = (await (await app.request(`/api/namespaces/default/cards/${made.metadata.name}`)).json()) as Card;
  assert.equal(read.status.labelsLeftOut, undefined, 'a read of the card says none');

  const plain = (await (await file('Plain idea')).json()) as Card;
  filedAs.push(plain.metadata.name);
  assert.equal(plain.status.labelsLeftOut, undefined, 'none left out, none said');
});

test('a card file that does not parse is listed all the same, its status saying why, and read alone with that why', async (t) => {
  fs.mkdirSync(inbox, { recursive: true });
  fs.writeFileSync(path.join(inbox, 'y-broken.md'), '---\nnot-a-key: 1\n---\nDo it.\n');
  t.onTestFinished(() => dropCard(root, 'y-broken'));
  const listed = (await list('/api/cards')).body.items.find((c) => c.metadata.name === 'y-broken');
  assert.ok(listed, 'listed, never hidden');
  assert.equal('body' in listed.spec, false, 'a list carries no body');
  assert.match(listed.status.error ?? '', /not-a-key/, 'its status says why, naming the key');
  const read = (await (await app.request('/api/namespaces/default/cards/y-broken')).json()) as typeof Card.Type;
  assert.match(read.status.error ?? '', /not-a-key/);
});

test('a list asked as a Table answers the columns nemia get cards prints and a row per card of the page, the card beside its cells', async () => {
  const res = await app.request('/api/namespaces/default/cards?limit=2&labelSelector=team%3Dcore', { headers: { accept: TABLE_ACCEPT } });
  assert.equal(res.status, 200);
  const table = (await res.json()) as Table;
  assert.equal(table.kind, 'Table');
  assert.equal(table.apiVersion, 'meta.k8s.io/v1');
  const names = table.columnDefinitions.map((c) => c.name);
  assert.deepEqual(names.slice(0, 4), ['Name', 'Title', 'Workflow', 'Repo']);
  const cell = (row: Table['rows'][number], name: string) => row.cells[names.indexOf(name)];
  assert.deepEqual(
    table.rows.map((row) => [cell(row, 'Name'), cell(row, 'Title'), cell(row, 'State'), cell(row, 'Queued')]),
    [
      ['c-2', 'Do c-2.', 'filed', null],
      ['c-4', 'Do c-4.', 'filed', null],
    ],
  );
  assert.equal((table.rows[0]?.object as Card | undefined)?.kind, 'Card');
  const plain = await list('/api/cards');
  assert.equal(plain.body.kind, 'CardList', 'a list asked for no Table is the CardList');
});

test('POST a started card to resend: filed as <run>-resent in its namespace, handed the run; REFUSED: in flight 409, another namespace 404, a path 422', async (t) => {
  const headers = { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' };
  const runs = path.join(root, 'runs');
  fs.mkdirSync(runs, { recursive: true });
  const run = (id: string, from: string) =>
    plantRun(
      root,
      id,
      JSON.stringify({
        id,
        repo: '/code/app',
        workspace: '/code/app',
        baseRef: 'abc123',
        branch: 'main',
        isolate: true,
        brief: 'A brief',
        workflowDir: '/code/app/workflows',
        createdAt: '2026-11-05T00:00:00.000Z',
        stepsFiles: keepSteps(root, [{ name: 'implement', after: [], body: 'Implement it.' }]),
        steps: { implement: { taskId: null } },
        from: { inbox: from },
      }),
    );
  card('r-ended', { team: 'core' });
  card('r-working');
  run('ended-c3', 'r-ended');
  plantMarker(root, 'ended-c3', 'cancelled', '2026-11-05T01:00:00.000Z');
  run('working-d4', 'r-working');
  t.onTestFinished(() => {
    for (const name of ['r-ended', 'r-working', 'ended-c3-resent']) dropCard(root, name);
    for (const file of ['ended-c3.json', 'working-d4.json']) fs.rmSync(path.join(runs, file), { force: true });
    dropMarker(root, 'ended-c3', 'cancelled');
  });
  const post = (url: string, body: unknown) => app.request(url, { method: 'POST', headers, body: JSON.stringify(body) });

  const sent = await post('/api/namespaces/default/cards/r-ended/resend', { workflow: 'intake' });
  assert.equal(sent.status, 201);
  const answer = (await sent.json()) as typeof CardResent.Type;
  assert.equal(answer.card.metadata.name, 'ended-c3-resent');
  assert.equal(answer.card.metadata.namespace, 'default');
  assert.equal(answer.card.spec.workflow, 'intake');
  assert.deepEqual(answer.card.spec.from, ['ended-c3']);
  assert.deepEqual(answer.from, { card: 'r-ended', run: 'ended-c3' });
  assert.equal(answer.cancelled, undefined, 'a run that has ended is not cancelled again');
  assert.ok(cardText(root, 'ended-c3-resent') !== null);

  assert.equal((await post('/api/namespaces/default/cards/r-ended/resend', {})).status, 409, 'sent on once');
  assert.equal((await post('/api/namespaces/default/cards/r-working/resend', {})).status, 409, 'its run is still at work');
  assert.equal((await post('/api/namespaces/a/cards/r-working/resend', {})).status, 404);
  assert.equal((await post('/api/namespaces/default/cards/r-working/resend', { workflow: 'a/b' })).status, 422);
  assert.ok(cardText(root, 'working-d4-resent') === null, 'nothing filed for a refused card');
});

test('POST a run no card started to resend: filed as <run>-resent from its brief, handed the run; REFUSED: in flight 409, from a card 422, unknown 404, a path 422', async (t) => {
  const headers = { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' };
  const runs = path.join(root, 'runs');
  fs.mkdirSync(runs, { recursive: true });
  const run = (id: string, more: object = {}) =>
    plantRun(
      root,
      id,
      JSON.stringify({
        id,
        repo: '/code/app',
        workspace: '/code/app',
        baseRef: 'abc123',
        branch: 'main',
        isolate: true,
        brief: 'A loose brief',
        workflowDir: '/code/app/workflows',
        createdAt: '2026-11-05T00:00:00.000Z',
        stepsFiles: keepSteps(root, [{ name: 'implement', after: [], body: 'Implement it.' }]),
        steps: { implement: { taskId: null } },
        ...more,
      }),
    );
  run('loose-e5');
  plantMarker(root, 'loose-e5', 'cancelled', '2026-11-05T01:00:00.000Z');
  run('working-f6');
  run('carded-g7', { from: { inbox: 'some-card' } });
  t.onTestFinished(() => {
    dropCard(root, 'loose-e5-resent');
    for (const file of ['loose-e5.json', 'working-f6.json', 'carded-g7.json']) fs.rmSync(path.join(runs, file), { force: true });
    dropMarker(root, 'loose-e5', 'cancelled');
  });
  const post = (url: string, body: unknown) => app.request(url, { method: 'POST', headers, body: JSON.stringify(body) });

  const sent = await post('/api/namespaces/default/runs/loose-e5/resend', { workflow: 'intake' });
  assert.equal(sent.status, 201);
  const answer = (await sent.json()) as typeof RunResent.Type;
  assert.equal(answer.card.metadata.name, 'loose-e5-resent');
  assert.equal(answer.card.spec.workflow, 'intake');
  assert.deepEqual(answer.card.spec.from, ['loose-e5']);
  assert.equal(answer.from.run, 'loose-e5');
  assert.ok(cardText(root, 'loose-e5-resent') !== null);

  assert.equal((await post('/api/namespaces/default/runs/loose-e5/resend', {})).status, 409, 'sent on once');
  assert.equal((await post('/api/namespaces/default/runs/working-f6/resend', {})).status, 409, 'still at work');
  assert.equal((await post('/api/namespaces/default/runs/carded-g7/resend', {})).status, 422, 'a card started it: send the card on');
  assert.equal((await post('/api/namespaces/default/runs/no-such-h8/resend', {})).status, 404);
  assert.equal((await post('/api/namespaces/default/runs/working-f6/resend', { workflow: 'a/b' })).status, 422);
  assert.ok(cardText(root, 'working-f6-resent') === null, 'nothing filed for a refused run');
});

test('a card filed into a factory that requires a label key it lacks is filed, and says the key on its answer and on every read', async (t) => {
  const headers = { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' };
  const filedAs: string[] = [];
  plantFactory(root, 'needy', JSON.stringify({ volumes: [], requiredLabels: ['team'], labelValues: { team: ['core', 'web'] } }));
  plantFactory(root, 'easy', JSON.stringify({ volumes: [] }));
  t.onTestFinished(() => {
    for (const name of filedAs) dropCard(root, name);
    for (const name of ['needy', 'easy']) dropFactory(root, name);
  });
  const file = async (namespace: string, payload: object) => {
    const res = await app.request(`/api/namespaces/${namespace}/cards`, { method: 'POST', headers, body: JSON.stringify(payload) });
    assert.equal(res.status, 201, await res.clone().text());
    const made = (await res.json()) as Card;
    filedAs.push(made.metadata.name);
    return made;
  };
  const bare = await file('needy', { body: 'Needs a team' });
  assert.deepEqual(bare.status.labelsMissing, [{ key: 'team', takes: ['core', 'web'] }]);
  const read = (await (await app.request(`/api/namespaces/needy/cards/${bare.metadata.name}`)).json()) as Card;
  assert.deepEqual(read.status.labelsMissing, [{ key: 'team', takes: ['core', 'web'] }]);
  assert.equal((await file('needy', { body: 'Has a team', label: ['team=core'] })).status.labelsMissing, undefined);
  assert.equal((await file('easy', { body: 'Needs nothing' })).status.labelsMissing, undefined);
});
