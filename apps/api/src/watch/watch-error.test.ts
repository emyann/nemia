/**
 * A watch that fails once its stream has begun, by each of its two loops (`watch.ts`), sends one ERROR, last, whose object is the plain
 * Status, asked for its objects or as a `Table`: a list read again that its route refuses, in the route's own words, and a revision
 * compacted away under a watch that follows the keyspace. The beats are shortened, never waited out.
 */
import { root } from '../../test/harness.ts';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { Layer, Schema } from 'effect';
import { Hono } from 'hono';
import { compactedAt, plantCard } from 'agent-orchestrator/testing';
import { API_VERSION, NotFound, Table, TABLE_ACCEPT, WatchedObject, watchEventOf } from 'objects';
import { appOf, liveOf } from '../app.ts';
import { type ApiEnv, Beats } from '../layer.ts';
import { acceptsTable } from '../objects/table.ts';
import { answeredWith, statusOfRefused } from '../objects/refused.ts';
import { watchable } from './watch.ts';

const { app, runtime } = appOf(
  Layer.merge(liveOf(), Layer.succeed(Beats)({ ...Beats.defaultValue(), watch: '50 millis', feed: '50 millis' })),
);

/** Each form a watch is asked in: the headers that ask it, and how its events are read. */
const FORMS = [
  { form: 'objects', headers: {}, event: watchEventOf(WatchedObject) },
  { form: 'a Table', headers: { accept: TABLE_ACCEPT }, event: watchEventOf(Table) },
] as const;

/** The types of the events of `answer`, read until the api ends it, `marked` called at the first BOOKMARK, and the Status of its last. */
async function endOf(answer: Response, event: (typeof FORMS)[number]['event'], marked: () => void = () => undefined) {
  assert.equal(answer.status, 200);
  assert.ok(answer.body);
  const decoder = new TextDecoder();
  let text = '';
  let done = false;
  for await (const chunk of answer.body) {
    text += decoder.decode(chunk, { stream: true });
    if (done || !text.includes('"BOOKMARK"')) continue;
    done = true;
    marked();
  }
  const frames = text.split('\n\n').filter((frame) => frame !== '');
  const events = frames.map((frame) => Schema.decodeUnknownSync(Schema.fromJsonString(event))(frame.replace(/^data: /, '')));
  const last = events.at(-1);
  assert.ok(last?.type === 'ERROR', `the last event is an ERROR, not ${last?.type}`);
  return { types: events.map((e) => e.type), status: last.object };
}

const thing = {
  apiVersion: API_VERSION,
  kind: 'Thing',
  metadata: { name: 't-1', creationTimestamp: '2026-11-05T10:00:00.000Z', resourceVersion: '1' },
};

/** The list of `thing` alone, as objects or as a `Table`. */
const listed = (table: boolean) =>
  table
    ? {
        kind: 'Table',
        apiVersion: 'meta.k8s.io/v1',
        metadata: {},
        columnDefinitions: [{ name: 'Name', type: 'string', format: '', description: 'Its name.', priority: 0 }],
        rows: [{ cells: ['t-1'], object: { kind: 'PartialObjectMetadata', apiVersion: 'meta.k8s.io/v1', metadata: thing.metadata } }],
      }
    : { apiVersion: API_VERSION, kind: 'ThingList', metadata: {}, items: [thing] };

const refused = new NotFound({ message: 'the factory of these things is gone', details: { name: 'things' } });

for (const { form, headers, event } of FORMS)
  test(`a list read again and refused ends the watch of ${form} with an ERROR of the list's own Status`, async () => {
    let reads = 0;
    const things = new Hono<ApiEnv>()
      .use(async (c, next) => {
        c.set('runtime', runtime);
        await next();
      })
      .get(
        '/things',
        watchable((c) => (reads++ === 0 ? c.json(listed(acceptsTable(c.req.header('accept')))) : answeredWith(c, refused)), {
          kind: 'Thing',
          table: true,
          watched: true,
        }),
      );
    const { types, status } = await endOf(await things.request('/things?watch=true', { headers }), event);
    assert.deepEqual(types, ['ADDED', 'BOOKMARK', 'ERROR']);
    assert.deepEqual(status, statusOfRefused(refused));
  });

for (const [i, { form, headers, event }] of FORMS.entries())
  test(`a revision compacted away under a watch of ${form} ends it with an ERROR of reason Gone`, async () => {
    const answer = await app.request('/api/namespaces/default/cards?watch=true', { headers });
    const { status } = await endOf(answer, event, () => {
      plantCard(root, `e-${i}`, 'Do it.\n');
      plantCard(root, `e-${i}`, 'Do it again.\n');
      const T0 = (i + 1) * 1_000_000;
      compactedAt(root, 300_000, T0);
      compactedAt(root, 300_000, T0 + 300_001);
    });
    assert.deepEqual([status.code, status.reason], [410, 'Gone']);
  });
