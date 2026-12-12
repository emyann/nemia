/**
 * A card's page draws each key a card may set, a row each, made of the Card in one place (`cardKeysOf`): the rows the api's retired
 * `GET /api/inbox/:name` answered, in `CARD_KEYS`' order, each value as it wrote it and each meaning `CARD_KEY_MEANINGS`' — and none for
 * an entry that does not read as a card. A card's `from:` is the Card written whole (`setCardFrom`): read, then sent back with its spec but
 * `from`, its labels and the `resourceVersion` it was read at.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { CARD_KEYS, CARD_KEY_MEANINGS } from 'objects';
import { cardKeysOf, setCardFrom } from '../src/lib/api/inbox.ts';
import { cardObject } from './factory.fixture.ts';
import { apiAnswers } from './network.ts';

describe("cardKeysOf: a Card's keys as the card page's rows, only the keys it sets, in order, each with its meaning", () => {
  test('every key set: a row each, models, from, after, labels and files as chips, the rest text', () => {
    const card = cardObject({
      metadata: { namespace: 'mill', labels: { team: 'web', area: 'board' } },
      spec: {
        gate: 'design',
        model: { implement: 'fable', review: 'opus' },
        from: ['r-1', 'r-2'],
        after: ['cache-the-views-k2q9', 'parse-the-flag-1x2y'],
        queued: '2026-09-30T05:01:00.000Z',
        files: [
          { name: 'shot.png', file: `file_${'a'.repeat(32)}` },
          { name: 'run.log', file: `file_${'b'.repeat(32)}` },
        ],
      },
    });
    const meaning = (key: (typeof CARD_KEYS)[number]) => CARD_KEY_MEANINGS[key].replaceAll('`', '');
    assert.deepEqual(cardKeysOf(card), [
      { key: 'workflow', value: { type: 'text', text: 'build', mono: true }, meaning: meaning('workflow') },
      { key: 'repo', value: { type: 'text', text: '/work/repo', mono: true }, meaning: meaning('repo') },
      { key: 'queued', value: { type: 'text', text: '2026-09-30T05:01:00.000Z', mono: true }, meaning: meaning('queued') },
      { key: 'gate', value: { type: 'text', text: 'design', mono: true }, meaning: meaning('gate') },
      { key: 'model', value: { type: 'chips', items: ['implement=fable', 'review=opus'], many: 'model' }, meaning: meaning('model') },
      { key: 'factory', value: { type: 'text', text: 'mill', mono: true }, meaning: meaning('factory') },
      { key: 'from', value: { type: 'chips', items: ['r-1', 'r-2'], many: 'from' }, meaning: meaning('from') },
      {
        key: 'after',
        value: { type: 'chips', items: ['cache-the-views-k2q9', 'parse-the-flag-1x2y'], many: 'after' },
        meaning: meaning('after'),
      },
      { key: 'labels', value: { type: 'chips', items: ['area=board', 'team=web'], many: 'labels' }, meaning: meaning('labels') },
      { key: 'files', value: { type: 'chips', items: ['shot.png', 'run.log'], many: 'files' }, meaning: meaning('files') },
    ]);
  });
  test('a key the card does not set has no row: a card with only a workflow and a model gives those two; the default namespace is no factory', () => {
    const card = cardObject({ metadata: { namespace: 'default' }, spec: { workflow: 'quick', model: { implement: 'fable' } } });
    const { repo: _, queued: __, gate: ___, from: ____, after: _____, files: ______, ...bare } = card.spec;
    const rows = cardKeysOf({ ...card, spec: bare });
    assert.deepEqual(
      rows?.map((row) => row.key),
      ['workflow', 'model'],
    );
  });
  test('an entry that does not read as a card has no keys', () => {
    assert.equal(cardKeysOf(cardObject({ status: { error: 'no frontmatter' } })), null);
  });
});

/** Every request answered with `card` as JSON, for the length of the test: what was sent, each as its method, path and body. */
function answering(t: { onTestFinished: (fn: () => void) => void }, card: unknown) {
  const sent: Array<{ method: string; path: string; body: unknown }> = [];
  apiAnswers(async (url, { method, body }) => {
    sent.push({ method, path: new URL(url, 'http://board').pathname, body: body && JSON.parse(body) });
    return new Response(JSON.stringify(card), { status: 200, headers: { 'content-type': 'application/json' } });
  });
  return sent;
}

describe('setCardFrom: the card read, then written whole with its from replaced, queued as read, its labels and the version it was read at', () => {
  test('runs set: from replaced, every other key of the spec kept', async (t) => {
    const card = cardObject({ metadata: { namespace: 'mill', labels: { team: 'web' } }, spec: { from: ['r-9'], gate: 'design' } });
    const sent = answering(t, card);
    await setCardFrom({ name: card.metadata.name, factory: 'mill' }, ['r-1', 'r-2']);
    const path = `/api/namespaces/mill/cards/${card.metadata.name}`;
    assert.deepEqual(
      sent.map(({ method, path }) => `${method} ${path}`),
      [`GET ${path}`, `PUT ${path}`],
    );
    assert.deepEqual(sent[1]?.body, {
      metadata: { resourceVersion: card.metadata.resourceVersion, labels: { team: 'web' } },
      spec: { ...card.spec, from: ['r-1', 'r-2'] },
    });
  });
  test('no runs: from taken off, a card of no factory written in default', async (t) => {
    const card = cardObject({ metadata: { namespace: 'default' }, spec: { from: ['r-9'] } });
    const sent = answering(t, card);
    await setCardFrom({ name: card.metadata.name, factory: null }, []);
    const { from: _, ...kept } = card.spec;
    assert.equal(sent[1]?.path, `/api/namespaces/default/cards/${card.metadata.name}`);
    assert.deepEqual(sent[1]?.body, { metadata: { resourceVersion: card.metadata.resourceVersion, labels: {} }, spec: kept });
  });
});
