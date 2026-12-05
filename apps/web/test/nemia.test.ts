/**
 * Nemia on the board: her session's state said in the board's words (`NEMIA_STATE_WORDS`), kept while any factory is above Manual, the
 * levels picked among and the one a fresh session is asked at, a factory's level in words, her spend in words, and the mirror of what
 * the api answers of her, which decodes her level and memory and refuses an answer it does not read.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { NEMIA_STATES } from 'objects';
import { retryUnlessGone } from '../src/lib/api/gone.ts';
import { ReadRefusal, UnreadAnswer } from '../src/lib/api/read.ts';
import {
  levelQuery,
  nemiaFactQuery,
  nemiaMemoryQuery,
  type FactoryLevel,
  type NemiaLevel,
  type NemiaMemory,
} from '../src/lib/api/nemia.ts';
import { clockWord } from '../src/lib/quota.ts';
import {
  factoryWords,
  freshLevel,
  LEVELS,
  PRUNE_WORDS,
  RAISE_STRETCHES,
  raisesOver,
  spendWords,
  NEMIA_STATE_WORDS,
} from '../src/lib/nemia.ts';
import { apiAnswers } from './network.ts';

/** Where she is, as the api answers it: off, never set, unless `over` says otherwise. */
const nemiaLevel = (over: Partial<NemiaLevel> = {}) =>
  ({
    level: 'manual',
    since: null,
    task: null,
    phase: null,
    sessionId: null,
    reach: [],
    bridge: null,
    state: 'resting',
    outdated: false,
    spend: null,
    allows: [],
    factories: [],
    untrusted: null,
    unkept: null,
    ...over,
  }) satisfies NemiaLevel;

/** A factory at Manual by default, the store's, raised to Semi-auto until 18:00 UTC. */
const raised: FactoryLevel = {
  factory: 'mill',
  level: 'semi-auto',
  default: 'manual',
  own: null,
  raise: { level: 'semi-auto', until: '2026-10-05T18:00:00.000Z' },
};

/** Her session up: Semi-auto, filed and reached. */
const up = nemiaLevel({
  level: 'semi-auto',
  since: '2026-10-05T12:00:00.000Z',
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

describe("LEVELS, freshLevel, raisesOver, factoryWords, spendWords: her levels, a factory's raise, her spend and the prune words", () => {
  test("a factory's words name a raise's end and the default after it, else whose default it is", () => {
    const now = new Date('2026-10-05T12:00:00.000Z');
    assert.equal(
      factoryWords(raised, false, now),
      `Raised until ${clockWord(new Date('2026-10-05T18:00:00.000Z'), now)}, then Manual (the store's).`,
    );
    assert.equal(
      factoryWords({ ...raised, level: 'semi-auto', own: 'semi-auto', default: 'semi-auto', raise: null }, false, now),
      'Semi-auto by default (its own).',
    );
    assert.equal(
      factoryWords({ ...raised, factory: 'default', level: 'manual', raise: null }, true, now),
      "Manual by default (the store's level, for runs in no factory).",
    );
  });
  test('each stretch a raise is offered for is digits and a unit the api reads, up to a week', () => {
    for (const word of RAISE_STRETCHES) assert.match(word, /^([1-9]\d*[mh]|[1-7]d)$/, word);
  });
  test('the levels are picked among lowest first, and a fresh session keeps her level above Manual, Semi-auto from Manual', () => {
    assert.deepEqual([...LEVELS], ['manual', 'semi-auto', 'auto']);
    assert.equal(freshLevel('auto'), 'auto', 'a fresh session at Auto stays at Auto');
    assert.equal(freshLevel('semi-auto'), 'semi-auto');
    assert.equal(freshLevel('manual'), 'semi-auto');
  });
  test('a factory is raised to each level over its default, lowest first, and to none over Auto', () => {
    assert.deepEqual([...raisesOver('manual')], ['semi-auto', 'auto']);
    assert.deepEqual([...raisesOver('semi-auto')], ['auto']);
    assert.equal(raisesOver('auto').length, 0);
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

const readLevel = levelQuery.queryFn as unknown as () => Promise<NemiaLevel>;
const readMemory = nemiaMemoryQuery.queryFn as unknown as () => Promise<NemiaMemory>;
const readFact = nemiaFactQuery('style').queryFn as unknown as () => Promise<NemiaMemory>;

describe('levelQuery, nemiaMemoryQuery, nemiaFactQuery: what the api answers of her, read back or refused', () => {
  test('her level reads back what the api answered, a key it does not read dropped', async (t) => {
    answering(t, { ...up, spend: { usd: 1, measured: 1, unmeasured: 0 }, allows: ['Bash(ls)'], later: true });
    assert.deepEqual(await readLevel(), { ...up, spend: { usd: 1, measured: 1, unmeasured: 0 }, allows: ['Bash(ls)'] });
  });
  test("each factory's level reads back; REFUSED: a factory at a level the board has no word for, and a row with no raise", async (t) => {
    answering(t, { ...up, factories: [raised] });
    assert.deepEqual((await readLevel()).factories, [raised]);
    answering(t, { ...up, factories: [{ ...raised, level: 'on' }] });
    await assert.rejects(readLevel(), (err: unknown) => err instanceof UnreadAnswer && /at factories\[0\]\.level/.test(err.message));
    const { raise: _raise, ...noRaise } = raised;
    answering(t, { ...up, factories: [noRaise] });
    await assert.rejects(
      readLevel(),
      (err: unknown) => err instanceof UnreadAnswer && /at factories\[0\]\.raise, the value is missing/.test(err.message),
    );
  });
  test('why her folder could not be trusted reads back; REFUSED: an answer with no untrusted', async (t) => {
    answering(t, { ...up, untrusted: 'the file did not read: fix it' });
    assert.equal((await readLevel()).untrusted, 'the file did not read: fix it');
    const { untrusted: _untrusted, ...noUntrusted } = up;
    answering(t, noUntrusted);
    await assert.rejects(
      readLevel(),
      (err: unknown) => err instanceof UnreadAnswer && /at untrusted, the value is missing/.test(err.message),
    );
  });
  test('REFUSED: a level the board has no word for, and an answer with no reach', async (t) => {
    answering(t, { ...up, level: 'on' });
    await assert.rejects(readLevel(), (err: unknown) => err instanceof UnreadAnswer && /at level/.test(err.message));
    const { reach: _reach, ...noReach } = up;
    answering(t, noReach);
    await assert.rejects(readLevel(), (err: unknown) => err instanceof UnreadAnswer && /at reach, the value is missing/.test(err.message));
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
