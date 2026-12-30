/**
 * Every list watched (`?watch=true`, src/watch/watch.ts): the initial state as an ADDED per object then a BOOKMARK at the keyspace head;
 * a card filed, relabelled, tried and dropped arriving as ADDED, MODIFIED and DELETED, the DELETED naming the card and the revision that
 * removed it; a watch from a revision (a list's, an event's) sent the objects changed after it and no state, refused 410 where
 * compaction removed the revision, 400 past the head or for no version; a labelSelector kept on every read, a card relabelled out of it
 * DELETED; the runs of a store holding one watched, plain and namespaced, from a revision as any other kind (its status record moved
 * sends the run once, MODIFIED); a fieldSelector
 * of the runs' state kept on every read, a run waiting sent no MODIFIED for its clock alone and approved out of waiting DELETED; every
 * GET list of the `Api` watchable, and as a `Table` where it answers one; the watch's query refused before any
 * stream; the feed's reader let go when the request is aborted; and the Event list's watch resumed from a `resourceVersion` (a page's, or
 * the last event's), sent no state, its refusals 400, 410 and 422. The beats are shortened (`Beats.feed`, `Beats.watch`), never waited out.
 */
import { root } from '../../test/harness.ts';
import { passed, passing } from '../../test/passed.ts';
import { test, type TestContext } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect, Layer, Metric, Schema } from 'effect';
import { FEED_FOLLOWERS, feedCursorText, type KindChange } from 'agent-orchestrator';
import { dropFeed, feedEnd, taskJournalWritten } from 'agent-orchestrator/testing';
import { Table, TABLE_ACCEPT, WatchedObject, watchEventOf, type Status } from 'objects';
import { appOf, liveOf } from '../app.ts';
import { ENDPOINTS } from '../objects/endpoints.ts';
import { Beats } from '../layer.ts';
import { framesOfChanges, WatchPage } from './watch.ts';
import { framer } from './frames.ts';
import { seenOf } from './pages.ts';
import { sentKeys } from './sent.ts';
import { plantAppliedFactory } from '../../test/applied-factory.ts';
import { until, type Waiter } from '../../test/waits.ts';
import {
  compactedAt,
  definitionsIndexed,
  dropRun,
  dropRunStatus,
  keepSteps,
  plantCard,
  plantDuties,
  plantRun,
  plantRunStatus,
  plantRow,
  dropCard,
  dropRow,
  RunId,
  runDoorAt,
} from 'agent-orchestrator/testing';

/** Waits for `ok`, read every 20 ms, said as `what` if it never comes. */
const waitFor = (t: Waiter, ok: () => boolean, what: string) => until(t, ok, what, { everyMs: 20 });

const { app: served, runtime } = appOf(
  Layer.merge(liveOf(), Layer.succeed(Beats)({ ...Beats.defaultValue(), watch: '50 millis', feed: '50 millis' })),
);
const app = passing(served, runtime);
plantAppliedFactory(root, 'sdlc');
const WatchEvent = watchEventOf(WatchedObject);
type WatchEvent = typeof WatchEvent.Type;

/** A card filed by hand in `default`, with the labels given in its front matter, its record planted over what is there. */
const card = (name: string, labels: Record<string, string> = {}) => {
  const keys = Object.entries(labels);
  const front = keys.length ? `---\nlabels: { ${keys.map(([k, v]) => `${k}: ${v}`).join(', ')} }\n---\n` : '';
  plantCard(root, name, `${front}Do ${name}.\n`);
};

card('w-1', { team: 'core' });
card('w-2', { team: 'infra' });

/** A watch opened on `url` with `headers`: each event as it arrives, read off the stream by `decoded`, and the abort that ends it. */
async function watchedAs<E extends { readonly type: string }>(
  t: Waiter,
  url: string,
  over: { request: typeof app.request },
  headers: Record<string, string>,
  decoded: (data: unknown) => E,
) {
  const gone = new AbortController();
  const res = await over.request(url, { signal: gone.signal, headers });
  assert.equal(res.status, 200, url);
  assert.match(res.headers.get('content-type') ?? '', /text\/event-stream/, `${url} answers a stream`);
  const events: E[] = [];
  const reader = res.body?.getReader();
  assert.ok(reader, 'the stream has a body');
  const decoder = new TextDecoder();
  let held = '';
  const read = (async () => {
    for (;;) {
      const { done, value } = await reader.read().catch(() => ({ done: true, value: undefined }));
      if (done) return;
      held += decoder.decode(value, { stream: true });
      let end: number;
      while ((end = held.indexOf('\n\n')) !== -1) {
        const frame = held.slice(0, end);
        held = held.slice(end + 2);
        const data = frame
          .split('\n')
          .filter((l) => l.startsWith('data:'))
          .map((l) => l.slice(5).trimStart())
          .join('\n');
        if (data !== '') events.push(decoded(JSON.parse(data)));
      }
    }
  })();
  const initial = async () => {
    await waitFor(t, () => events.some((e) => e.type === 'BOOKMARK'), `the first BOOKMARK of ${url}`);
    return events.slice(
      0,
      events.findIndex((e) => e.type === 'BOOKMARK'),
    );
  };
  const stop = async () => {
    gone.abort();
    await reader.cancel().catch(() => undefined);
    await read;
  };
  return { events, initial, stop };
}

/** A watch of the objects of `url`. */
const watch = (t: Waiter, url: string, over: { request: typeof app.request } = app) =>
  watchedAs(t, url, over, {}, Schema.decodeUnknownSync(WatchEvent));

/** A watch of `url` asked as a `Table`. */
const watchTable = (t: Waiter, url: string) =>
  watchedAs(t, url, app, { accept: TABLE_ACCEPT }, Schema.decodeUnknownSync(watchEventOf(Table)));

/** The objects the rows of a `Table` watch's `events` carry. */
const rowObjects = (events: Awaited<ReturnType<typeof watchTable>>['events']) =>
  events.flatMap((e) =>
    e.type === 'BOOKMARK' || e.type === 'ERROR' ? [] : e.object.rows.map((row) => Schema.decodeUnknownSync(WatchedObject)(row.object)),
  );

const named = (e: WatchEvent) => (e.type === 'BOOKMARK' || e.type === 'ERROR' ? '' : e.object.metadata.name);
const changes = (events: readonly WatchEvent[], name: string) => events.filter((e) => named(e) === name).map((e) => e.type);

test('a watch of cards sends each as ADDED, then a BOOKMARK; then a card filed ADDED, relabelled MODIFIED, dropped DELETED', async (t) => {
  const w = await watch(t, '/api/namespaces/default/cards?watch=true');
  try {
    const initial = await w.initial();
    assert.ok(initial.every((e) => e.type === 'ADDED' && e.object.kind === 'Card'));
    assert.ok(['w-1', 'w-2'].every((n) => initial.some((e) => named(e) === n)));
    card('w-3', { team: 'core' });
    await waitFor(t, () => changes(w.events, 'w-3').includes('ADDED'), "changes(w.events, 'w-3').includes('ADDED')");
    card('w-3', { team: 'docs' });
    await waitFor(t, () => changes(w.events, 'w-3').includes('MODIFIED'), "changes(w.events, 'w-3').includes('MODIFIED')");
    dropCard(root, 'w-3');
    await waitFor(t, () => changes(w.events, 'w-3').includes('DELETED'), "changes(w.events, 'w-3').includes('DELETED')");
    const deleted = w.events.find((e) => e.type === 'DELETED' && named(e) === 'w-3');
    assert.match(
      deleted?.type === 'DELETED' ? (deleted.object.metadata.resourceVersion ?? '') : '',
      /^[1-9][0-9]*$/,
      'DELETED carries the revision',
    );
    assert.deepEqual(changes(w.events, 'w-3'), ['ADDED', 'MODIFIED', 'DELETED'], 'a change sends one event');
    assert.deepEqual(changes(w.events, 'w-1'), ['ADDED'], 'a card that did not change is sent once');
  } finally {
    await w.stop();
  }
});

test('a watch reads its list through every page: over more cards than a page holds, each is sent ADDED once', async (t) => {
  const paged = appOf(
    Layer.mergeAll(liveOf(), Layer.succeed(Beats)({ ...Beats.defaultValue(), watch: '50 millis' }), Layer.succeed(WatchPage)(2)),
  );
  const names = ['wp-1', 'wp-2', 'wp-3', 'wp-4', 'wp-5'];
  for (const name of names) card(name, { pages: 'yes' });
  t.onTestFinished(() => {
    for (const name of names) dropCard(root, name);
  });
  const w = await watch(t, '/api/namespaces/default/cards?watch=true&labelSelector=pages%3Dyes', paged.app);
  try {
    const initial = await w.initial();
    assert.deepEqual(initial.map(named).sort(), names, 'every card of three pages of two, once each');
    card('wp-6', { pages: 'yes' });
    names.push('wp-6');
    await waitFor(t, () => changes(w.events, 'wp-6').includes('ADDED'), 'a card filed after, on the third page, ADDED');
    assert.deepEqual(changes(w.events, 'wp-1'), ['ADDED'], 'a card on the first page is not sent DELETED by a read again of later pages');
  } finally {
    await w.stop();
  }
});

test('a card tried arrives as MODIFIED at a higher resourceVersion, its record beside it moved', async (t) => {
  card('st-1');
  const w = await watch(t, '/api/namespaces/default/cards?watch=true');
  try {
    const initial = await w.initial();
    const sent = initial.find((e) => named(e) === 'st-1');
    assert.ok(sent?.type === 'ADDED');
    plantRow(
      root,
      'card_tries',
      'st-1',
      JSON.stringify({ at: '2026-11-05T10:00:00.000Z', text: '# st-1\n', repo: '/code/app', why: 'not offered', refused: true }),
    );
    await waitFor(t, () => changes(w.events, 'st-1').includes('MODIFIED'), 'st-1 MODIFIED once the tick has tried it');
    const modified = w.events.find((e) => e.type === 'MODIFIED' && named(e) === 'st-1');
    assert.ok(modified?.type === 'MODIFIED');
    assert.ok(
      Number(modified.object.metadata.resourceVersion) > Number(sent.object.metadata.resourceVersion),
      'its resourceVersion moved with the record beside it',
    );
  } finally {
    await w.stop();
    dropRow(root, 'card_tries', 'st-1');
  }
});

test('a watch from the resourceVersion of a list sends the cards changed since and no state, then follows', async (t) => {
  card('rv-1');
  const list = (await (await app.request('/api/namespaces/default/cards')).json()) as {
    metadata: { resourceVersion: string };
    items: { metadata: { name: string; resourceVersion: string } }[];
  };
  assert.match(list.metadata.resourceVersion, /^[0-9]+$/, 'the list says the keyspace head it was read at');
  assert.ok(
    list.items.every((o) => Number(o.metadata.resourceVersion) <= Number(list.metadata.resourceVersion)),
    'no card is past the list',
  );
  card('rv-1', { team: 'moved' });
  const w = await watch(t, `/api/namespaces/default/cards?watch=true&resourceVersion=${list.metadata.resourceVersion}`);
  try {
    const initial = await w.initial();
    assert.deepEqual(
      initial.map((e) => `${e.type} ${named(e)}`),
      ['MODIFIED rv-1'],
      'only the card that changed after the list, and none of the others',
    );
    card('rv-2');
    await waitFor(t, () => changes(w.events, 'rv-2').includes('ADDED'), 'a card filed after is ADDED');
    const bookmarks = w.events.filter((e) => e.type === 'BOOKMARK');
    assert.match(bookmarks[0]?.object.metadata.resourceVersion ?? '', /^[0-9]+$/, 'a BOOKMARK says the head');
  } finally {
    await w.stop();
    dropCard(root, 'rv-1');
    dropCard(root, 'rv-2');
  }
});

test('a watch from the list of agents read while one has no sweep yet is not refused, and is sent that agent when the sweep writes it', async (t) => {
  const file = path.join(root, 'workflows', 'agents', 'unswept.md');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, '---\nrole: sweeper\ndescription: Waits for a sweep.\n---\nSweep it.\n');
  const list = (await (await app.request('/api/namespaces/default/agents')).json()) as { metadata: { resourceVersion: string } };
  const w = await watch(t, `/api/namespaces/default/agents?watch=true&resourceVersion=${list.metadata.resourceVersion}`);
  try {
    await w.initial();
    await definitionsIndexed(root);
    await waitFor(t, () => changes(w.events, 'unswept').length > 0, 'the agent the sweep wrote arrives as an ordinary change');
  } finally {
    await w.stop();
    fs.rmSync(file, { force: true });
  }
});

test('a resourceVersion of a watch past the head is refused 400, one that is no version 400, and one compaction removed 410', async () => {
  const url = (rv: string) => `/api/namespaces/default/cards?watch=true&resourceVersion=${rv}`;
  const list = (await (await app.request('/api/namespaces/default/cards')).json()) as { metadata: { resourceVersion: string } };
  const head = Number(list.metadata.resourceVersion);
  for (const rv of [String(head + 1000), 'abc', '007', '-1']) {
    const res = await app.request(url(rv));
    assert.equal(res.status, 400, rv);
    assert.equal(((await res.json()) as Status).details?.causes?.[0]?.field, 'query.resourceVersion', `${rv} names the key`);
  }
  card('gone-1');
  const T0 = 1_000_000;
  compactedAt(root, 300_000, T0);
  compactedAt(root, 300_000, T0 + 300_001);
  const expired = await app.request(url('0'));
  assert.equal(expired.status, 410, 'a revision older than what compaction kept');
  assert.equal(typeof ((await expired.json()) as { message: unknown }).message, 'string');
  dropCard(root, 'gone-1');
});

test('a labelSelector keeps its cards on every read, and a card relabelled out of it arrives as DELETED', async (t) => {
  card('s-1', { team: 'core' });
  const w = await watch(t, '/api/namespaces/default/cards?watch=true&labelSelector=team%3Dcore');
  try {
    const initial = await w.initial();
    assert.ok(initial.every((e) => e.type === 'ADDED' && e.object.metadata.labels?.team === 'core'));
    assert.ok(initial.some((e) => named(e) === 's-1'));
    card('s-1', { team: 'infra' });
    await waitFor(t, () => changes(w.events, 's-1').includes('DELETED'), "changes(w.events, 's-1').includes('DELETED')");
  } finally {
    await w.stop();
  }
});

/** The keyspace head a list of the cards says it was read at. */
const headOfCards = async () =>
  ((await (await app.request('/api/namespaces/default/cards')).json()) as { metadata: { resourceVersion: string } }).metadata
    .resourceVersion;

test('a watch resumed from a revision sends DELETED for a card its selector held that was removed since, and none for one it never kept', async (t) => {
  card('rd-1', { team: 'core' });
  card('rd-2', { team: 'infra' });
  const at = await headOfCards();
  dropCard(root, 'rd-1');
  dropCard(root, 'rd-2');
  t.onTestFinished(() => dropCard(root, 'rd-1'));
  const w = await watch(t, `/api/namespaces/default/cards?watch=true&resourceVersion=${at}&labelSelector=team%3Dcore`);
  try {
    const initial = await w.initial();
    assert.deepEqual(
      initial.map((e) => `${e.type} ${named(e)}`),
      ['DELETED rd-1'],
      'the card the selector kept is DELETED, the one it never kept is sent nothing',
    );
  } finally {
    await w.stop();
  }
});

test('a watch resumed from a revision sends DELETED for a card relabelled out of its selector since', async (t) => {
  card('rl-1', { team: 'core' });
  const at = await headOfCards();
  card('rl-1', { team: 'infra' });
  t.onTestFinished(() => dropCard(root, 'rl-1'));
  const w = await watch(t, `/api/namespaces/default/cards?watch=true&resourceVersion=${at}&labelSelector=team%3Dcore`);
  try {
    const initial = await w.initial();
    assert.deepEqual(
      initial.map((e) => `${e.type} ${named(e)}`),
      ['DELETED rl-1'],
    );
  } finally {
    await w.stop();
  }
});

/** A task's journal under the engine's store, as the engine writes it: filed, run and signed off done, settled. */
const doneTask = (taskId: string) => {
  const at = '2026-11-05T06:00:00.000Z';
  const closeout = { outcome: 'done', summary: 'Designed it.', needs: null, artifacts: [] };
  const events = [
    { kind: 'filed', at, brief: 'Design it.', cwd: '/code/app', maxAttempts: 1, harness: 'codex' },
    { kind: 'starting', at, attempt: 1 },
    { kind: 'spawned', at, attempt: 1 },
    { kind: 'ended', at, attempt: 1, sessionId: `ae/${taskId}/1`, observed: 'done', reason: 'harness', closeout },
    { kind: 'settled', at, outcome: 'succeeded' },
  ];
  taskJournalWritten(root, taskId, events.map((e) => `${JSON.stringify(e)}\n`).join(''));
};

/** A run of `default` waiting at its `design` gate, its task done, its record laid by hand and taken away after `t`. */
const gatedRun = (t: TestContext, id: string, createdAt = '2026-11-05T06:00:00.000Z') => {
  t.onTestFinished(() => dropRun(root, id));
  doneTask(`t-${id}`);
  fs.mkdirSync(path.join(root, 'runs'), { recursive: true });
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
      brief: 'Design it.',
      workflowDir: path.join(root, 'no-such-workflow'),
      createdAt,
      stepsFiles: keepSteps(root, [
        { name: 'design', after: [], body: 'Design it.', harness: 'codex' },
        { name: 'implement', after: ['design'], body: 'Implement it.', harness: 'codex' },
      ]),
      gates: ['design'],
      steps: { design: { taskId: `t-${id}` }, implement: { taskId: null } },
    }),
  );
};

test('a watch of the runs over a store holding one, plain and namespaced, sends it ADDED as a Run carrying a resourceVersion, then a BOOKMARK of Run', async (t) => {
  const id = 'r-watch-plain';
  gatedRun(t, id);
  for (const url of ['/api/runs?watch=true', '/api/namespaces/default/runs?watch=true']) {
    const w = await watch(t, url);
    try {
      const sent = (await w.initial()).find((e) => named(e) === id);
      assert.ok(sent && sent.type === 'ADDED', `${url}: the run is sent ADDED`);
      assert.equal(sent.object.kind, 'Run');
      assert.equal(typeof sent.object.metadata.resourceVersion, 'string', `${url}: the Run carries a resourceVersion`);
      assert.equal(w.events.find((e) => e.type === 'BOOKMARK')?.object.kind, 'Run', `${url}: the BOOKMARK names Run`);
    } finally {
      await w.stop();
    }
  }
});

test('a watch of the runs by state sends no MODIFIED for the clock alone: a run that waits, then is approved, arrives as ADDED, then DELETED, and nothing between', async (t) => {
  const id = 'r-watch-gated';
  gatedRun(t, id);
  const w = await watch(t, '/api/runs?watch=true&fieldSelector=status.state%3Dwaiting');
  try {
    const initial = await w.initial();
    const sent = initial.find((e) => named(e) === id);
    assert.ok(sent && sent.type === 'ADDED', 'the run at its gate is among the waiting');
    assert.equal(sent.object.kind, 'Run');
    assert.equal((sent.object.status as { state?: string }).state, 'waiting', 'with the frame its list carries');
    const other = 'r-watch-gated-later';
    const plantedAt = Date.now();
    gatedRun(t, other, new Date(plantedAt).toISOString());
    await passed(runtime);
    await waitFor(t, () => changes(w.events, other).length > 0, `${other} sent once it waits`);
    assert.deepEqual(
      changes(w.events, other),
      ['ADDED'],
      `${other} ADDED once it waits, whichever of its record and its pass the watch read first`,
    );
    const receivedAt = Date.now();
    const added = w.events.find((e) => named(e) === other);
    assert.ok(added && added.type === 'ADDED', `${other} sent ADDED`);
    const status = added.object.status as { wallMs?: number; clock?: { wallMs?: number } } | undefined;
    const wallMs = status?.wallMs ?? -1;
    assert.ok(wallMs >= 0 && wallMs <= receivedAt - plantedAt, `its wall time measured to the read that sent it, got ${wallMs}`);
    assert.equal(status?.clock?.wallMs, wallMs, 'its clock measured to the same instant');
    assert.deepEqual(changes(w.events, id), ['ADDED'], 'its clock moving between the reads is no change of it');
    const approved = await app.request(`/api/namespaces/default/runs/${id}/steps/design/approve`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin', host: '127.0.0.1:8787' },
      body: '{}',
    });
    assert.equal(approved.status, 202, await approved.clone().text());
    await passed(runtime);
    await waitFor(t, () => changes(w.events, id).includes('DELETED'), `${id} DELETED once it waits no more`);
    const after = changes(w.events, id);
    assert.deepEqual(
      [after[0], after.at(-1)],
      ['ADDED', 'DELETED'],
      'the approval is written to the run, and it leaves the waiting once judged',
    );
    assert.deepEqual(changes(w.events, other), ['ADDED'], 'the run still waiting has no change');
  } finally {
    await w.stop();
  }
});

test('a watch of the runs resumed from a revision sends DELETED for a run its selector held that was removed since, and none for one it never kept', async (t) => {
  const listed = async () => {
    const { metadata, items } = (await (await app.request('/api/runs')).json()) as {
      metadata: { resourceVersion: string };
      items: { metadata: { name: string; labels: Record<string, string> } }[];
    };
    return { at: metadata.resourceVersion, items };
  };
  for (const id of ['r-held', 'r-other']) gatedRun(t, id);
  for (const [id, team] of [
    ['r-held', 'core'],
    ['r-other', 'infra'],
  ] as const)
    await runDoorAt(root, (door) => door.labels.put(RunId.read(id), { team }));
  await passed(runtime);
  const { at, items } = await listed();
  assert.equal(items.find((item) => item.metadata.name === 'r-held')?.metadata.labels.team, 'core');
  dropRun(root, 'r-held');
  dropRun(root, 'r-other');
  const w = await watch(t, `/api/namespaces/default/runs?watch=true&resourceVersion=${at}&labelSelector=team%3Dcore`);
  try {
    const initial = await w.initial();
    assert.deepEqual(
      initial.map((e) => `${e.type} ${named(e)}`),
      ['DELETED r-held'],
    );
  } finally {
    await w.stop();
  }
});

test('a watch of the runs that owe a duty sends a run ADDED when it is asked, and DELETED when it is answered', async (t) => {
  gatedRun(t, 'w-owes');
  plantDuties(root, 'w-owes', [{ name: 'preview-gone', phase: 'teardown', program: 'preview' }]);
  await passed(runtime);
  const w = await watch(t, '/api/runs?watch=true&fieldSelector=status.owes%3Dpreview-gone');
  try {
    assert.deepEqual(await w.initial(), [], 'not asked, it owes nothing');
    await runDoorAt(root, (door) => door.duties.ask(RunId.read('w-owes'), 'teardown', null));
    await waitFor(t, () => changes(w.events, 'w-owes').includes('ADDED'), 'the run is sent once it is asked');
    const answer = { status: 'True', message: '', at: '2026-11-05T07:00:00.000Z', by: 'preview' } as const;
    await runDoorAt(root, (door) =>
      door.duties.answer(RunId.read('w-owes'), 'preview-gone', { writer: { person: false, holds: true }, tried: 1 }, answer),
    );
    await waitFor(t, () => changes(w.events, 'w-owes').includes('DELETED'), 'and leaves once it is answered');
    assert.deepEqual(changes(w.events, 'w-owes'), ['ADDED', 'DELETED']);
  } finally {
    await w.stop();
  }
});

test('a MODIFIED of a run the watcher was never sent is sent ADDED by a watch opened from its state, and MODIFIED by one resumed from a revision or for a run it was sent', () => {
  const object = {
    apiVersion: 'nemia/v1',
    kind: 'Run',
    metadata: { name: 'r-entered', namespace: 'default', creationTimestamp: new Date(0).toISOString(), resourceVersion: '7' },
  } as unknown as WatchedObject;
  const read = { versions: [], objects: new Map([['default/r-entered', seenOf(object)]]), unnamed: [], at: 7 };
  const change: KindChange = { namespace: 'default', name: 'r-entered', change: 'MODIFIED', revision: 7, standing: true, was: null };
  const filter = { whole: false, heldBefore: () => null };
  const sent = (known: string[], holdsAll: boolean) =>
    framesOfChanges('Run', 5, [change], read, sentKeys(known), holdsAll, filter, framer(false)).map(
      (f) => (JSON.parse(f.data) as { type: string }).type,
    );
  assert.deepEqual(sent([], true), ['ADDED'], 'the run comes into the selection of a watch that holds all it was sent');
  assert.deepEqual(sent([], false), ['MODIFIED'], 'a watch resumed from a revision cannot say its watcher never held it');
  assert.deepEqual(sent(['default/r-entered'], true), ['MODIFIED'], 'a run the watcher was sent is modified');
});

test('a step finishing moves the run: a watch of the runs from before it is sent the run once, MODIFIED, at the revision its status record is at', async (t) => {
  const id = 'r-watch-status';
  gatedRun(t, id);
  t.onTestFinished(() => dropRunStatus(root, id));
  const read = async () =>
    (await (await app.request('/api/runs')).json()) as {
      metadata: { resourceVersion: string };
      items: { metadata: { name: string; resourceVersion: string }; spec: object; status: object }[];
    };
  const item = (await read()).items.find((o) => o.metadata.name === id);
  assert.ok(item, 'the run is listed, judged on demand where no record is');
  const recorded = (anchor: object) =>
    JSON.stringify({ metadata: item.metadata, spec: item.spec, status: { ...item.status, state: 'waiting' }, ...anchor });
  plantRunStatus(root, id, recorded({}));
  const before = await read();
  plantRunStatus(root, id, recorded({ anchor: { at: 1, growing: 'sessionsMs' } }));
  const after = await read();
  const served = after.items.find((o) => o.metadata.name === id);
  assert.equal(served?.metadata.resourceVersion, after.metadata.resourceVersion, 'the run is at the revision of its last record written');
  assert.ok(Number(after.metadata.resourceVersion) > Number(before.metadata.resourceVersion));
  const w = await watch(t, `/api/runs?watch=true&resourceVersion=${before.metadata.resourceVersion}`);
  try {
    assert.deepEqual(
      (await w.initial()).map((e) => `${e.type} ${named(e)}`),
      [`MODIFIED ${id}`],
      'the run once, and no other',
    );
  } finally {
    await w.stop();
  }
});

test('a watch of the runs from a revision past the head is refused 400, and one compaction removed 410, as of any watched kind', async () => {
  const list = (await (await app.request('/api/runs')).json()) as { metadata: { resourceVersion: string } };
  const ahead = await app.request(`/api/runs?watch=true&resourceVersion=${Number(list.metadata.resourceVersion) + 1000}`);
  assert.equal(ahead.status, 400);
  const T0 = 2_000_000;
  compactedAt(root, 300_000, T0);
  compactedAt(root, 300_000, T0 + 300_001);
  const expired = await app.request('/api/runs?watch=true&resourceVersion=0');
  assert.equal(expired.status, 410);
});

test('the watch refuses watch=yes, and limit or continue beside watch=true, with 400 before any stream, a Table asked of a list that answers none with 406; an unknown namespace is the list own refusal', async () => {
  const causes = (body: unknown) => body as { reason: string; details?: { causes?: unknown } };
  for (const [query, field] of [
    ['watch=yes', 'query.watch'],
    ['watch=true&limit=2', 'query.limit'],
    ['watch=true&continue=YQ', 'query.continue'],
    ['watch=true&resourceVersion=1&resourceVersion=2', 'query.resourceVersion'],
  ] as const) {
    const res = await app.request(`/api/cards?${query}`);
    assert.equal(res.status, 400, query);
    const refused = causes(await res.json());
    assert.equal(refused.reason, 'BadRequest', query);
    assert.deepEqual(
      refused.details?.causes,
      [{ reason: field === 'query.resourceVersion' ? 'FieldValueDuplicate' : 'FieldValueNotSupported', field }],
      query,
    );
  }
  const rows = await app.request('/api/auditevents?watch=true', { headers: { accept: TABLE_ACCEPT } });
  assert.equal(rows.status, 406);
  assert.equal(causes(await rows.json()).reason, 'NotAcceptable');
  const plain = await app.request('/api/namespaces/nowhere/hires');
  const watched = await app.request('/api/namespaces/nowhere/hires?watch=true');
  assert.notEqual(plain.status, 200);
  assert.equal(watched.status, plain.status, 'the list refuses as it would unwatched');
  assert.equal(typeof ((await watched.json()) as { message: unknown }).message, 'string');
});

/** The feed's live readers in this process, as the package counts them. */
const followers = () => Effect.runSync(Metric.value(FEED_FOLLOWERS)).value;

test('aborting a watch lets its feed reader go', async (t) => {
  const before = followers();
  const w = await watch(t, '/api/events?watch=true');
  await w.initial();
  await waitFor(t, () => followers() > before, 'followers() > before');
  await w.stop();
  await waitFor(t, () => followers() === before, 'followers() === before');
});

/**
 * Every GET of a collection the `Api` serves, its params filled: a namespace `default`, a template the store builds in (`sdlc`). A
 * collection is what the Api declares one: an endpoint whose success has a `kind` ending in `List` (`ENDPOINTS`, read off `Api`) — so
 * neither the builder's `keys` (a `KeyForm`), nor the server's reads, nor a run's reads under its name, which are no list of a kind; nor
 * the discovery document (`/api`), a list of resources rather than of objects, nor the record of writes (`/api/auditevents`), which is
 * append-only and read by a page, from a cursor, never followed.
 */
const collections = ENDPOINTS.filter(
  (e) => e.method === 'GET' && e.path !== '/api' && e.path !== '/api/auditevents' && e.kinds.some((k) => k.endsWith('List')),
).map((e) => ({ url: e.path.replace(':namespace', 'default').replace(':name', 'sdlc'), table: e.kinds.includes('Table') }));

test('every list the Api serves answers ?watch=true with its objects ADDED, then a BOOKMARK of its kind', async (t) => {
  assert.ok(collections.length >= 15, `${collections.length} lists found`);
  for (const { url } of collections) {
    const plain = await app.request(url);
    assert.equal(plain.status, 200, `${url} lists`);
    const list = (await plain.json()) as { kind: string };
    const w = await watch(t, `${url}?watch=true`);
    try {
      const initial = await w.initial();
      const kind = list.kind.replace(/List$/, '');
      assert.ok(
        initial.every((e) => e.type === 'ADDED' && e.object.kind === kind),
        `${url}: every initial event an ADDED ${kind}`,
      );
      const bookmark = w.events.find((e) => e.type === 'BOOKMARK');
      assert.equal(bookmark?.object.kind, kind, `${url}: the BOOKMARK names ${kind}`);
    } finally {
      await w.stop();
    }
  }
});

test('every list that answers a Table sends, watched as one, a row for each object its watch sends, then a BOOKMARK of its kind', async (t) => {
  const tables = collections.filter(({ table }) => table);
  assert.ok(tables.length >= 15, `${tables.length} lists that answer a Table found`);
  for (const { url } of tables) {
    const objects = await watch(t, `${url}?watch=true`);
    const rows = await watchTable(t, `${url}?watch=true`);
    try {
      const sent = (await objects.initial()).flatMap((e) => (e.type === 'BOOKMARK' || e.type === 'ERROR' ? [] : [e.object.metadata]));
      const initial = await rows.initial();
      assert.deepEqual(
        rowObjects(initial).map(({ metadata }) => `${metadata.namespace ?? ''}/${metadata.name}`),
        sent.map(({ namespace, name }) => `${namespace ?? ''}/${name}`),
        `${url}: a row for each object`,
      );
      const [first] = initial;
      if (first?.type === 'ADDED')
        assert.equal(first.object.rows[0]?.cells.length, first.object.columnDefinitions.length, `${url}: a cell for each column`);
      const kindOf = (events: readonly { type: string; object: { kind: string } }[]) =>
        events.find((e) => e.type === 'BOOKMARK')?.object.kind;
      assert.equal(kindOf(rows.events), kindOf(objects.events), `${url}: the BOOKMARK of an object watch`);
    } finally {
      await objects.stop();
      await rows.stop();
    }
  }
});

const feed = path.join(root, 'feed.jsonl');

/** A run's line of the feed as the tick writes it: when, which run, its word, and its factory's label. */
const runLine = (run: string, factory: string) =>
  `${JSON.stringify({ at: '2026-11-05T10:00:00.000Z', run, word: 'running', labels: { run, factory } })}\n`;

/** The runs the Events among `events` are about, in the order sent, with what was said of each. */
const runsSaid = (events: readonly WatchEvent[]) =>
  events.flatMap((e) =>
    e.type === 'BOOKMARK' || e.type === 'ERROR' ? [] : [`${e.type} ${(e.object as { involved?: { name?: string } }).involved?.name ?? ''}`],
  );

test('a watch of the events sends each as ADDED, then a BOOKMARK, then each line the tick writes as one ADDED, never twice', async (t) => {
  fs.appendFileSync(feed, runLine('ev-1', 'mill') + runLine('ev-2', 'press'));
  const w = await watch(t, '/api/events?watch=true');
  try {
    const initial = await w.initial();
    assert.ok(['ev-1', 'ev-2'].every((run) => runsSaid(initial).includes(`ADDED ${run}`)));
    fs.appendFileSync(feed, runLine('ev-3', 'mill'));
    await waitFor(t, () => runsSaid(w.events).includes('ADDED ev-3'), 'ev-3 ADDED');
    fs.appendFileSync(feed, runLine('ev-4', 'mill'));
    await waitFor(t, () => runsSaid(w.events).includes('ADDED ev-4'), 'ev-4 ADDED');
    assert.deepEqual(
      runsSaid(w.events).filter((said) => /ev-[1-4]$/.test(said)),
      ['ADDED ev-1', 'ADDED ev-2', 'ADDED ev-3', 'ADDED ev-4'],
      'each line once, in the order written',
    );
  } finally {
    await w.stop();
  }
});

test('a watch of the events asked as a Table sends each line the tick writes as the row a page prints of it', async (t) => {
  const w = await watchTable(t, '/api/events?watch=true');
  try {
    await w.initial();
    const before = w.events.length;
    fs.appendFileSync(feed, runLine('tb-1', 'mill'));
    const rows = () => w.events.slice(before).flatMap((e) => (e.type === 'BOOKMARK' || e.type === 'ERROR' ? [] : e.object.rows));
    await waitFor(t, () => rows().some(({ cells }) => cells.some((cell) => String(cell).endsWith('/tb-1'))), 'the row of tb-1');
  } finally {
    await w.stop();
  }
});

test("a namespace's watch of the events sends none of another factory's", async (t) => {
  const w = await watch(t, '/api/namespaces/mill/events?watch=true');
  try {
    await w.initial();
    fs.appendFileSync(feed, runLine('ns-press', 'press') + runLine('ns-mill', 'mill'));
    await waitFor(t, () => runsSaid(w.events).includes('ADDED ns-mill'), 'ns-mill ADDED');
    assert.ok(!runsSaid(w.events).some((said) => said.endsWith('press') || said === 'ADDED ev-2'), 'no Event of press');
  } finally {
    await w.stop();
  }
});

/** The `resourceVersion` the Event list answers on its page: the feed's end as read. */
const listedAt = async (url = '/api/events?limit=1') => {
  const res = await app.request(url);
  assert.equal(res.status, 200, url);
  const at = ((await res.json()) as { metadata: { resourceVersion?: string } }).metadata.resourceVersion;
  assert.ok(at !== undefined, `${url} carries metadata.resourceVersion`);
  return at;
};

test("a list of events answers the feed's end as its resourceVersion, and a watch from it sends no state, only each line after it", async (t) => {
  fs.appendFileSync(feed, runLine('rv-1', 'mill'));
  const at = await listedAt();
  assert.equal(at, feedCursorText(feedEnd(root)), "the page's resourceVersion is the cursor of the feed's last row");
  const w = await watch(t, `/api/events?watch=true&resourceVersion=${at}`);
  try {
    fs.appendFileSync(feed, runLine('rv-2', 'mill'));
    await waitFor(t, () => runsSaid(w.events).includes('ADDED rv-2'), 'rv-2 ADDED');
    assert.ok(!runsSaid(w.events).includes('ADDED rv-1'), 'a line before the resourceVersion asked is not sent');
    assert.ok(!runsSaid(w.events).includes('ADDED ev-1'), 'no state is sent');
    assert.deepEqual(
      w.events[0],
      { type: 'BOOKMARK', object: { apiVersion: 'nemia/v1', kind: 'Event', metadata: { resourceVersion: at } } },
      'nothing was written after it before it opened: the first event is the BOOKMARK that says so, at the byte asked',
    );
  } finally {
    await w.stop();
  }
});

test('a watch resumed from an earlier resourceVersion sends the lines written since, then a BOOKMARK at the end it opened on, then what follows', async (t) => {
  const from = await listedAt();
  fs.appendFileSync(feed, runLine('bk-1', 'mill') + runLine('bk-2', 'press'));
  const end = feedCursorText(feedEnd(root));
  const w = await watch(t, `/api/events?watch=true&resourceVersion=${from}&labelSelector=factory%3Dmill`);
  try {
    await waitFor(t, () => w.events.some((e) => e.type === 'BOOKMARK'), 'the BOOKMARK of what was written before it opened');
    const caught = w.events.findIndex((e) => e.type === 'BOOKMARK');
    const mark = w.events[caught];
    assert.ok(mark?.type === 'BOOKMARK');
    assert.deepEqual(runsSaid(w.events.slice(0, caught)), ['ADDED bk-1'], 'the line its selector keeps, before the BOOKMARK');
    assert.equal(mark.object.metadata.resourceVersion, end, 'at the end of the feed it opened on, a line it does not keep past');
    fs.appendFileSync(feed, runLine('bk-3', 'mill'));
    await waitFor(t, () => runsSaid(w.events).includes('ADDED bk-3'), 'bk-3 ADDED after the BOOKMARK');
  } finally {
    await w.stop();
  }
});

test('a watch resumed from the resourceVersion of the last event it was sent repeats nothing and loses no line', async (t) => {
  const first = await watch(t, `/api/events?watch=true&resourceVersion=${await listedAt()}`);
  let last: string | undefined;
  try {
    fs.appendFileSync(feed, runLine('rs-1', 'mill'));
    await waitFor(t, () => runsSaid(first.events).includes('ADDED rs-1'), 'rs-1 ADDED');
    last = first.events.flatMap((e) => (e.type === 'ADDED' ? [e.object.metadata.resourceVersion] : [])).at(-1);
  } finally {
    await first.stop();
  }
  assert.ok(last !== undefined);
  fs.appendFileSync(feed, runLine('rs-2', 'mill'));
  const again = await watch(t, `/api/events?watch=true&resourceVersion=${last}`);
  try {
    await waitFor(t, () => runsSaid(again.events).includes('ADDED rs-2'), 'rs-2, written while no watch was open, ADDED');
    assert.ok(!runsSaid(again.events).includes('ADDED rs-1'), 'the line already sent is not sent again');
  } finally {
    await again.stop();
  }
});

test('a resourceVersion that is no cursor is refused 400 naming it; one of the feed of before the table, past the end or before the lines kept 410; a bad selector 422', async () => {
  for (const url of ['/api/events?watch=true&resourceVersion=abc', '/api/events?watch=true&resourceVersion=f007']) {
    const res = await app.request(url);
    assert.equal(res.status, 400, url);
    assert.equal(((await res.json()) as Status).details?.causes?.[0]?.field, 'query.resourceVersion', `${url} names the key`);
  }
  const rows = feedEnd(root);
  const end = feedCursorText(rows);
  assert.ok(dropFeed(root, 1) > 1);
  for (const at of ['4096', feedCursorText(rows + 100), 'f1']) {
    const res = await app.request(`/api/events?watch=true&resourceVersion=${at}`);
    assert.equal(res.status, 410, `resourceVersion ${at} of a feed of ${rows} rows`);
    assert.equal(typeof ((await res.json()) as { message: unknown }).message, 'string');
  }
  const bad = await app.request(`/api/events?watch=true&resourceVersion=${end}&labelSelector=((`);
  assert.equal(bad.status, 422, 'a selector the grammar refuses, before any stream');
  const nowhere = await app.request(`/api/namespaces/nowhere/events?watch=true&resourceVersion=${end}`);
  const plain = await app.request('/api/namespaces/nowhere/events');
  assert.equal(nowhere.status, plain.status, 'a namespace the list refuses is refused as it would be unwatched');
});
