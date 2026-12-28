/**
 * The feed model: a cursor is the id of a row from 0, a subscription's name refuses what `subscriptionNameRefusal` refuses and takes what
 * `nemia apply -f subscription.yaml` is given, a subscription decodes as its store reads one, a delivery as the deliverer
 * writes one, and each kind of line
 * decodes as the feed's writers write it.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { Option, Schema } from 'effect';
import {
  DaemonLine,
  Delivery,
  FactoryLine,
  FeedCursor,
  FeedLine,
  feedModel,
  ProposalLine,
  RunLine,
  StoreLine,
  Subscription,
  SubscriptionName,
} from './feed.model.ts';
import { DAEMON_STARTED, lineAsRead, startedLine, STORE, upgraded } from './feed.ts';
import { proposalLine } from '../proposal/news.ts';
import { aProposal } from '../../test/proposal-walks.ts';
import { DEFAULT_DIGEST_EVERY, DEFAULT_SELECTORS } from '../subscription/subscription.ts';

const AT = '2026-09-16T10:00:00.000Z';

/** Nemia's own subscription, as `nemia apply -f subscription.yaml` files it and `listSubscriptions` lists it. */
const NEMIA = {
  name: 'nemia',
  task: 'nemia-1',
  selectors: [...DEFAULT_SELECTORS],
  digestEvery: DEFAULT_DIGEST_EVERY,
  from: 'f12',
  scope: { agent: 'nemia' },
};

describe("a feed's cursor is a row id from 0, checked on create and read as any number", () => {
  test('REFUSED: below 0, or not whole', () => {
    for (const n of [-1, 1.5, Number.NaN]) assert.equal(Option.isNone(FeedCursor.create.option(n)), true, String(n));
  });
  test('takes the start and a row a read handed out', () => {
    for (const n of [0, 120]) assert.equal(Schema.is(FeedCursor.OnCreate)(n), true, String(n));
  });
  test('reads one written before the check', () => assert.equal(Schema.is(FeedCursor.OnRead)(-1), true));
});

describe("a subscription's name is checked on create by subscriptionNameRefusal's rule and read as any string", () => {
  test('refuses what subscriptionNameRefusal refuses', () => {
    for (const name of ['', '../x', 'a b', 'x.state', '-x'])
      assert.equal(Option.isNone(SubscriptionName.create.option(name)), true, JSON.stringify(name));
  });
  test('takes what nemia apply -f subscription.yaml is given', () => {
    for (const name of ['nemia', 'watch', 'a_b-2']) assert.equal(Schema.is(SubscriptionName.OnCreate)(name), true, name);
  });
  test('reads a name written before the check', () => assert.equal(Schema.is(SubscriptionName.OnRead)('a b'), true));
});

describe('a subscription decodes as its store lists one, and one its writer would refuse is refused', () => {
  test('scoped', () => assert.equal(Schema.decodeUnknownResult(Subscription)(NEMIA)._tag, 'Success'));
  test('unscoped', () => {
    const { scope: _, ...unscoped } = NEMIA;
    assert.equal(Schema.is(Subscription)(unscoped), true);
  });
  const rows: Record<string, object> = {
    'no selector': { ...NEMIA, selectors: [] },
    'a digest not above zero minutes': { ...NEMIA, digestEvery: 0 },
    'a scope that names no agent': { ...NEMIA, scope: {} },
  };
  for (const [row, sub] of Object.entries(rows)) test(`REFUSED: ${row}`, () => assert.equal(Schema.is(Subscription)(sub), false));
});

describe('a delivery decodes as the deliverer writes one, a stored one read as it is, and one the deliverer would not write is refused', () => {
  const kept = {
    name: 'nemia',
    of: { task: 'nemia-1', from: 'f12' },
    cursor: 'f30',
    digest: [upgraded({ at: AT, run: 'r-1', word: 'running' }), startedLine(5151, { kind: 'none' }, AT, 0)],
    since: { at: 1_000, mono: { boot: 'b', ms: 5 } },
  };
  test('with a digest and its time', () => assert.equal(Schema.decodeUnknownResult(Delivery)(kept)._tag, 'Success'));
  test('as a file of today holds one, a cursor back at the start, an empty digest and no time', () =>
    assert.equal(Schema.is(Delivery)({ name: 'nemia', of: { task: 'nemia-1', from: 'f12' }, cursor: 'f0', digest: [] }), true));
  test('nominal on read: a cursor of the feed of before the table, read as its text', () =>
    assert.equal(Schema.is(Delivery)({ ...kept, cursor: '4096' }), true));
  const rows: Record<string, object> = {
    'no subscription it was written for': { ...kept, of: undefined },
    'a digest of what is no line': { ...kept, digest: [{ word: 'running' }] },
    'a time that is no instant': { ...kept, since: { at: 'now' } },
  };
  for (const [row, delivery] of Object.entries(rows)) test(`REFUSED: ${row}`, () => assert.equal(Schema.is(Delivery)(delivery), false));
});

describe('each kind of line decodes as the feed’s writers write it, and as a line of the feed', () => {
  const rows: Record<string, [Schema.Constraint, unknown]> = {
    "a run's": [RunLine, upgraded({ at: AT, run: 'r-1', word: 'running' })],
    "a step's, with its try": [RunLine, { ...upgraded({ at: AT, run: 'r-1', step: 'review', word: 'blocked', note: 'x' }), try: 1 }],
    "a daemon's": [DaemonLine, startedLine(5151, { kind: 'none' }, AT, 0)],
    "the store's": [StoreLine, upgraded({ at: AT, store: STORE, word: 'store paused', note: `since ${AT}` })],
    "a factory's": [FactoryLine, upgraded({ at: AT, factory: 'acme', word: 'conflicts pending', labels: { factory: 'acme' } })],
    "a proposal's": [ProposalLine, proposalLine(aProposal('set-1'), 'file', AT)],
  };
  for (const [row, [schema, line]] of Object.entries(rows))
    test(row, () => {
      assert.equal(Schema.is(schema)(line), true);
      assert.equal(Schema.is(FeedLine)(line), true);
    });
  test("a run's line keeps the labels a person put on the run beside the closed five, and refuses one that is no string", () => {
    const line = { ...upgraded({ at: AT, run: 'r-1', word: 'running' }), labels: { run: 'r-1', workflow: 'build', team: 'core' } };
    const read = Schema.decodeUnknownSync(RunLine)(line);
    assert.deepEqual(read.labels, { run: 'r-1', workflow: 'build', team: 'core' });
    assert.equal(Schema.is(RunLine)({ ...line, labels: { run: 'r-1', team: 3 } }), false);
  });
  test("a person's act keeps who acted, a run's line and the store's alike; a line written before actors reads with none", () => {
    const actor = { kind: 'user', user: 'owner', token: 'laptop' } as const;
    const approved = { ...upgraded({ at: AT, run: 'r-1', step: 'plan', word: 'approved', note: `try 1 · at ${AT}` }), actor };
    const paused = { ...upgraded({ at: AT, store: STORE, word: 'store paused', note: `since ${AT}`, by: 'ann' }), actor };
    assert.deepEqual(Schema.decodeUnknownSync(RunLine)(approved).actor, actor);
    assert.deepEqual(Schema.decodeUnknownSync(StoreLine)(paused).actor, actor);
    assert.equal('actor' in Schema.decodeUnknownSync(RunLine)(upgraded({ at: AT, run: 'r-1', word: 'cancel asked' })), false);
    assert.equal(Schema.is(RunLine)({ ...approved, actor: { kind: 'robot' } }), false, 'an actor of no kind is refused');
  });
  test('REFUSED: a daemon line of another word', () =>
    assert.equal(Schema.is(DaemonLine)({ at: AT, daemon: 1, word: `not ${DAEMON_STARTED}` }), false));
  test('the model', () => {
    assert.deepEqual(feedModel.ids, { SubscriptionName: 'Subscription' });
    assert.deepEqual(feedModel.entities, [Subscription, Delivery, RunLine, DaemonLine, StoreLine, FactoryLine, ProposalLine]);
  });
});

test("a line written before WaitOn's `checkout` was renamed reads as a wait on `base`, and any other wait as it was written", () => {
  const line = { at: '2026-09-01T00:00:00.000Z', run: 'r-1', step: 'land', word: 'waiting on the checkout', reason: 'Waiting' };
  assert.equal(lineAsRead({ ...line, on: 'checkout' }).on, 'base');
  assert.equal(lineAsRead({ ...line, on: 'limit' }).on, 'limit');
  assert.equal(lineAsRead(line).on, undefined);
});
