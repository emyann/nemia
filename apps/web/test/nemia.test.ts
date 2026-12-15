/**
 * Nemia on the board: her session's state said in the board's words (`NEMIA_STATE_WORDS`), her role in words and what Turn on writes
 * (`nemiaTurnOn`), her spend in words, and the mirror of what the api answers of her, which decodes her status and memory and refuses
 * an answer it does not read.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { NEMIA_STATES } from 'objects';
import { retryUnlessGone } from '../src/lib/api/gone.ts';
import { ReadRefusal, UnreadAnswer } from '../src/lib/api/read.ts';
import {
  nemiaFactQuery,
  nemiaMemoryQuery,
  nemiaQuery,
  type NemiaBinding,
  type NemiaMemory,
  type NemiaStatus,
} from '../src/lib/api/nemia.ts';
import { herLine, isTurnOnRole, nemiaTurnOn, PRUNE_WORDS, roleWordOf, spendWords, NEMIA_STATE_WORDS } from '../src/lib/nemia.ts';
import { apiAnswers } from './network.ts';

/** Where she is, as the api answers it: bound nowhere, resting, unless `over` says otherwise. */
const nemiaStatus = (over: Partial<NemiaStatus> = {}) =>
  ({
    task: null,
    phase: null,
    sessionId: null,
    reach: [],
    bridge: null,
    state: 'resting',
    outdated: false,
    spend: null,
    allows: [],
    bindings: [],
    untrusted: null,
    unkept: null,
    ...over,
  }) satisfies NemiaStatus;

/** A binding of her in the factory `mill`, to `edit`. */
const bound: NemiaBinding = { factory: 'mill', binding: 'nemia', role: 'edit' };

/** Her session up: bound, filed and reached. */
const up = nemiaStatus({
  bindings: [bound],
  task: 'nemia-1',
  phase: 'working',
  sessionId: '0123456789abcdef',
  reach: ['attach 01234567', 'https://example.test/code/session_0123'],
  bridge: { url: 'https://example.test/code/session_0123', why: null },
  state: 'kept',
});

describe("NEMIA_STATE_WORDS: her session's state, said in the board's own words", () => {
  test('every state of her machine has a word and a sentence, and only a stopped one offers a fresh session', () => {
    for (const state of NEMIA_STATES) {
      const row = NEMIA_STATE_WORDS[state];
      assert.ok(row.word.length > 0 && row.title.length > 0, state);
      assert.equal(row.restart, state === 'stopped', state);
    }
  });
  test('the board says its own plain words, not the machine’s', () => {
    assert.deepEqual(
      NEMIA_STATES.map((state) => NEMIA_STATE_WORDS[state].word),
      ['resting', 'starting', 'untrusted', 'stuck', 'starting', 'working', 'talking', 'stopping', 'stopped'],
    );
  });
});

describe('her role, what Turn on writes, her spend and the prune words', () => {
  test('her widest role is said: Admin over Edit, Off where no binding names her, a line with her session beside it', () => {
    assert.equal(roleWordOf([]), 'Off');
    assert.equal(roleWordOf([bound]), 'Edit');
    assert.equal(roleWordOf([bound, { factory: null, binding: 'all', role: 'admin' }]), 'Admin');
    const session = { down: false, resting: false };
    assert.equal(herLine([bound], session), 'Edit · up');
    assert.equal(herLine([], { down: true, resting: false }), 'Off · down');
    assert.equal(herLine([{ ...bound, role: 'admin' }], { down: false, resting: true }), 'Admin · resting');
  });
  test('only edit and admin are the roles she is turned on with', () => {
    assert.equal(isTurnOnRole('edit') && isTurnOnRole('admin'), true);
    assert.equal(isTurnOnRole('view'), false);
  });
  test('Turn on with no factory chosen writes nothing; with some, one binding of the role to each, a repeat once', () => {
    assert.deepEqual(nemiaTurnOn([], 'edit'), { kind: 'none-chosen' });
    assert.deepEqual(nemiaTurnOn(['mill', 'quay', 'mill'], 'admin'), {
      kind: 'write',
      bindings: [
        { factory: 'mill', role: 'admin' },
        { factory: 'quay', role: 'admin' },
      ],
    });
  });
  test('her spend says one session or several, and names the unmeasured ones only when there are some', () => {
    assert.equal(
      spendWords({ usd: 0.5, measured: 1, unmeasured: 0 }),
      'Spent $0.50 over 1 session ended; her open one counts once it ends.',
    );
    assert.equal(
      spendWords({ usd: 2, measured: 2, unmeasured: 1 }),
      'Spent $2.00 over 2 sessions ended, 1 not measured; her open one counts once it ends.',
    );
    assert.equal(
      spendWords({ usd: 0.004, measured: 1, unmeasured: 0 }),
      'Spent $0.004 over 1 session ended; her open one counts once it ends.',
      'a spend under a cent keeps three figures',
    );
  });
  test('the prune words send a person to her, and spell no command', () => {
    assert.match(PRUNE_WORDS, /ask her/);
    assert.doesNotMatch(PRUNE_WORDS, /\bnemia [a-z]+/);
  });
});

/** Every read answering `body` as JSON, with `status`, for the length of the test. */
function answering(t: { onTestFinished: (fn: () => void) => void }, body: unknown, status = 200) {
  apiAnswers(async () => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }));
}

const readStatus = nemiaQuery.queryFn as unknown as () => Promise<NemiaStatus>;
const readMemory = nemiaMemoryQuery.queryFn as unknown as () => Promise<NemiaMemory>;
const readFact = nemiaFactQuery('style').queryFn as unknown as () => Promise<NemiaMemory>;

describe('nemiaQuery, nemiaMemoryQuery, nemiaFactQuery: what the api answers of her, read back or refused', () => {
  test('her status reads back what the api answered, a key it does not read dropped', async (t) => {
    answering(t, { ...up, spend: { usd: 1, measured: 1, unmeasured: 0 }, allows: ['Bash(ls)'], later: true });
    assert.deepEqual(await readStatus(), { ...up, spend: { usd: 1, measured: 1, unmeasured: 0 }, allows: ['Bash(ls)'] });
  });
  test('each binding reads back, a ClusterRoleBinding with no factory; REFUSED: a binding with no role', async (t) => {
    const cluster = { factory: null, binding: 'all', role: 'admin' };
    answering(t, { ...up, bindings: [bound, cluster] });
    assert.deepEqual((await readStatus()).bindings, [bound, cluster]);
    answering(t, { ...up, bindings: [{ factory: 'mill', binding: 'nemia' }] });
    await assert.rejects(
      readStatus(),
      (err: unknown) => err instanceof UnreadAnswer && err.place?._tag === 'MissingKey' && err.place.path.join('.') === 'bindings.0.role',
    );
  });
  test('why her folder could not be trusted reads back; REFUSED: an answer with no untrusted', async (t) => {
    answering(t, { ...up, untrusted: 'the file did not read: fix it' });
    assert.equal((await readStatus()).untrusted, 'the file did not read: fix it');
    const { untrusted: _untrusted, ...noUntrusted } = up;
    answering(t, noUntrusted);
    await assert.rejects(
      readStatus(),
      (err: unknown) => err instanceof UnreadAnswer && err.place?._tag === 'MissingKey' && err.place.path.join('.') === 'untrusted',
    );
  });
  test('REFUSED: a state the board has no word for, and an answer with no reach', async (t) => {
    answering(t, { ...up, state: 'on' });
    await assert.rejects(
      readStatus(),
      (err: unknown) => err instanceof UnreadAnswer && err.place?.path.join('.') === 'state' && err.place.input === 'on',
    );
    const { reach: _reach, ...noReach } = up;
    answering(t, noReach);
    await assert.rejects(
      readStatus(),
      (err: unknown) => err instanceof UnreadAnswer && err.place?._tag === 'MissingKey' && err.place.path.join('.') === 'reach',
    );
  });
  test('her memory reads with no fact asked, and one fact with its words', async (t) => {
    answering(t, { dir: '/store/nemia/memory', facts: ['style', 'owner'], fact: null });
    assert.deepEqual(await readMemory(), { dir: '/store/nemia/memory', facts: ['style', 'owner'], fact: null });
    answering(t, { dir: '/store/nemia/memory', facts: ['style'], fact: { name: 'style', text: 'Short sentences.\n' } });
    assert.deepEqual((await readFact()).fact, { name: 'style', text: 'Short sentences.\n' });
  });
  test('a fact she no longer keeps is said at once, never tried again; any other failure is', () => {
    const retry = nemiaFactQuery('gone').retry as (failures: number, error: unknown) => boolean;
    assert.equal(retry(0, new ReadRefusal('no such fact', 404)), false);
    assert.equal(retry(0, new ReadRefusal('down', 500)), true);
    assert.equal(retry(3, new ReadRefusal('down', 500)), false, 'three tries, as by default');
    assert.equal(retry, retryUnlessGone, 'the one rule of a read gone, never a copy');
  });
});
