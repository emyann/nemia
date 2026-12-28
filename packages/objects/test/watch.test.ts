/**
 * A watch's events (`src/watch.ts`): an ADDED of a Card and a BOOKMARK decoded through `watchEventOf(WatchedObject)` and encoded back
 * equal, the object's own keys kept; an ERROR carrying a Status whole, and refused carrying anything else; and a type out of
 * `WATCH_EVENT_TYPES` refused.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { Schema } from 'effect';
import { API_VERSION, Table, WatchedObject, watchEventOf } from 'objects';

const WatchEvent = watchEventOf(WatchedObject);

const card = {
  apiVersion: API_VERSION,
  kind: 'Card',
  metadata: { name: 'c1', namespace: 'default', creationTimestamp: '2026-11-05T10:00:00.000Z', resourceVersion: '7' },
  spec: { title: 'a card', body: 'what it asks' },
  status: { runs: [] },
};

test('an ADDED Card decodes and encodes back equal, its spec and status kept', () => {
  const added = { type: 'ADDED', object: card };
  const decoded = Schema.decodeUnknownSync(WatchEvent)(added);
  assert.deepEqual(Schema.encodeSync(WatchEvent)(decoded), added);
});

test('a BOOKMARK carries its kind and a resourceVersion alone, and decodes and encodes back equal', () => {
  const bookmark = { type: 'BOOKMARK', object: { apiVersion: API_VERSION, kind: 'Card', metadata: { resourceVersion: '12' } } };
  const decoded = Schema.decodeUnknownSync(WatchEvent)(bookmark);
  assert.deepEqual(Schema.encodeSync(WatchEvent)(decoded), bookmark);
});

const refused = {
  kind: 'Status',
  apiVersion: API_VERSION,
  status: 'Failure',
  code: 422,
  reason: 'Invalid',
  message: 'the run is longer than the api answers',
  details: { causes: [{ reason: 'AnswerTooLong' }] },
};

test('an ERROR carries a Status whole, of a watch of objects and of one asked as a Table, and decodes and encodes back equal', () => {
  const error = { type: 'ERROR', object: refused };
  for (const Event of [WatchEvent, watchEventOf(Table)]) {
    const decoded = Schema.decodeUnknownSync(Event)(error);
    assert.deepEqual(Schema.encodeSync(Event)(decoded), error);
  }
});

test('an ERROR carrying a Card, and a type out of WATCH_EVENT_TYPES, are refused', () => {
  assert.throws(() => Schema.decodeUnknownSync(WatchEvent)({ type: 'ERROR', object: card }));
  assert.throws(() => Schema.decodeUnknownSync(WatchEvent)({ type: 'CLOSED', object: card }));
});
