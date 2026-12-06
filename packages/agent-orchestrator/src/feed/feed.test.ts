/**
 * The feed on disk (`nemia watch`), as its writer and its readers make it, in a store of its own: the one-shots `recordFeed` writes
 * once per occurrence across a restart, a cursor that never passes a partial line, the lines `readFeed` reads whatever their shape, the
 * cursor a watch hands each line on with, a watch's races with the file it follows, and what `--help` says of it; and the pure parts —
 * `feedWords`, the fold and the diff, and the bytes a line is published at — beside the file, since what matters of them is
 * what the file ends up saying. `feedPhase` is a total table (`FEED_WORD`), held end to end by `test/run-feed.test.ts`.
 *
 * A run's feed as the tick writes it, pass by pass, and `nemia watch` reading it, is `test/run-feed.test.ts`'s; the hub and its live
 * readers `feed.verb.test.ts`'s.
 */
import { beforeAll, describe, test, vi } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { testEngine, bell, until, WAITED } from 'agent-runtime/testing';
import type { Run } from '../record/record.ts';
import { listing } from '../list/list.ts';
import {
  feedChanges,
  feedWords,
  FEED_VERSION,
  foldFeed,
  freshFold,
  isFactoryLine,
  isRunLine,
  isStoreLine,
  REMOVED,
  upgraded,
  type FactoryLine,
  type FeedConflicts,
  type FeedLine,
  type FeedPause,
  type FeedReadiness,
  type FeedWords,
  type Reason,
  type RunLine,
  type StoreLine,
} from './feed.ts';
import { publishedOf } from './published.ts';
import type { ReadinessPiece } from 'objects';
import { scratch } from 'test-kit/scratch';
import { listing as coded, listingInput, type ListedInput } from '../../test/assessed.ts';
import { reasonOf } from './reason.ts';
import { factoryLevelOf, type FactoryLevel, type FactoryLevelFile } from '../level/level.ts';
import { codedStep, runCodes, type CodedStep } from '../phase/phase.ts';
import * as store from './feed.store.ts';
import { main } from '../cli/main.ts';
import { engineOf } from '../runtime-client.ts';
import type { Env } from '../config/config.store.ts';

const ROOT = scratch('wf-feed-');
const FEED = path.join(ROOT, 'feed.jsonl');

const ENV: Env = { ...process.env, WF_ROOT: ROOT };
const { feedCursorRefusal, freshFeedMemo, readFeed, watchFeed } = store;
/** The lines the feed's writer wrote (`recordFeed`), as a pass hands it what it judged. */
const recordFeed = (...args: Parameters<typeof store.recordFeed>) => store.recordFeed(...args).lines;

/** Refused by name: exit 2, and the message — never `String(err)`, which starts with `Error: `. */
const refusedWith = (pattern: RegExp) => (err: Error & { exitCode?: number }) => err.exitCode === 2 && pattern.test(err.message);

/** A store with no feed. */
const emptyStore = () => fs.rmSync(FEED, { force: true });

/** Every line in the feed, read off the file as a reader with cursor 0 would. */
const lines = () => readFeed(ROOT, 0).lines.filter(isRunLine) satisfies RunLine[];
/** The store's lines in the feed: its pause put and lifted. */
const storeLines = () => readFeed(ROOT, 0).lines.filter(isStoreLine) satisfies StoreLine[];
const factoryLines = () => readFeed(ROOT, 0).lines.filter(isFactoryLine) satisfies FactoryLine[];
const size = () => fs.statSync(FEED, { throwIfNoEntry: false })?.size ?? 0;

/** What a pass judged of a step at work, with the calls `denials` says it was denied, and the labels a filing gives it. */
const atWork = (denials: readonly { step: string; try: number; call: string }[]) =>
  ({
    run: { word: 'running' },
    labels: { run: 'r-1', factory: 'nemia', workflow: 'build' },
    steps: [{ name: 'plan', word: 'running', labels: { run: 'r-1', factory: 'nemia', workflow: 'build', step: 'plan', agent: 'ada' } }],
    denials,
  }) satisfies FeedWords;

/** Every one-shot the feed holds, in order, with the fields a selector matches one by. */
const shots = () =>
  lines()
    .filter((l) => l.reason === 'ToolDenied')
    .map((l) => ({ step: l.step, word: l.word, note: l.note, call: l.call, try: l.try, type: l.type, source: l.source, waits: l.waits }));

/**
 * What a pass judged of a run a person has acted on, with the one-shots the pass read of it beside its words: a person's acts
 * (`actsOf`), the runtime's faults (`faultsOf`), and the two moments a hold is paired by.
 */
const withOnce = (once: Pick<FeedWords, 'acts' | 'faults' | 'held' | 'lifted' | 'unheld' | 'assignee' | 'unassigned'>) =>
  ({
    run: { word: 'running' },
    labels: { run: 'r-1', factory: 'nemia', workflow: 'build' },
    steps: [{ name: 'plan', word: 'running', labels: { run: 'r-1', factory: 'nemia', workflow: 'build', step: 'plan', agent: 'ada' } }],
    ...once,
  }) satisfies FeedWords;

/** Every line of one reason the feed holds, in order, with the fields a selector matches one by. */
const said = (reason: Reason) =>
  lines()
    .filter((l) => l.reason === reason)
    .map((l) => ({ run: l.run, step: l.step, word: l.word, note: l.note, try: l.try, type: l.type, source: l.source, waits: l.waits }));

/** A person's three acts on one run, each as the record carries them after the verb wrote the person's own file. */
const AT = '2026-10-16T04:00:00.000Z';
const APPROVED = { run: 'r-1', step: 'plan', word: 'approved', note: 'try 1 · at 2026-10-16T03:00:00.000Z', try: 1 };
const CANCELLED = { word: 'cancel asked', note: 'at 2026-10-16T03:30:00.000Z' };

describe("recordFeed writes a one-shot once per occurrence, counted off the feed's own lines, and a restarted daemon neither again nor never", () => {
  test('a denial journalled once writes one one-shot line over ten passes, counted by the step and the try alone — and a restart writes it neither again nor never', () => {
    emptyStore();
    const push = { step: 'plan', try: 1, call: 'Bash(git push)' };
    const memo = freshFeedMemo();
    const at = '2026-10-16T04:00:00.000Z';
    for (let i = 0; i < 10; i++) recordFeed(ROOT, new Map([['r-1', atWork([push])]]), { at, memo });
    assert.deepEqual(
      shots(),
      [
        {
          step: 'plan',
          word: 'denied: Bash(git push)',
          note: 'try 1',
          call: 'Bash(git push)',
          try: 1,
          type: 'Warning',
          source: 'runtime',
          waits: undefined,
        },
      ],
      'one denial the runtime journalled is one line, however many passes read it',
    );
    assert.equal(
      lines().find((l) => l.reason === 'ToolDenied')!.message,
      'denied: Bash(git push) · try 1',
      "the message a person reads is the owner's wording",
    );

    recordFeed(ROOT, new Map([['r-1', atWork([push, push])]]), { at, memo });
    recordFeed(ROOT, new Map([['r-1', atWork([push, push])]]), { at, memo });
    assert.equal(shots().length, 2, 'the same call denied a second time in the same try is one more line, and no repeat of the first');

    const restarted = freshFeedMemo();
    recordFeed(ROOT, new Map([['r-1', atWork([push, push])]]), { at, memo: restarted });
    assert.equal(shots().length, 2, 'a daemon with no fold reads the feed and writes neither of them again');
    recordFeed(ROOT, new Map([['r-1', atWork([push, push, push])]]), { at, memo: restarted });
    assert.equal(shots().length, 3, 'nor misses the third');
  });
  test('REFUSED: a one-shot is counted by the step and the try, not by what it reads back as a message', () => {
    emptyStore();
    const memo = freshFeedMemo();
    const at = '2026-10-16T04:00:00.000Z';
    const first = { step: 'plan', try: 1, call: 'Bash(ls)' };
    recordFeed(ROOT, new Map([['r-1', atWork([first])]]), { at, memo });
    assert.equal(shots().length, 1);
    const reworded = freshFeedMemo();
    recordFeed(ROOT, new Map([['r-1', atWork([{ ...first, call: 'Bash(ls) — reworded by a newer nemia' }])]]), { at, memo: reworded });
    assert.equal(shots().length, 1, 'a denial of the same step and try, worded anew, is the one the feed holds — not a second');
    recordFeed(ROOT, new Map([['r-1', atWork([first, { ...first, try: 2 }])]]), { at, memo: freshFeedMemo() });
    assert.equal(shots().length, 2, 'and the same call on another try is its own line');
  });
  test("a person's act is one line per act, never one per pass — and a restarted daemon writes it neither again nor never", () => {
    emptyStore();
    const memo = freshFeedMemo();
    const acts = withOnce({ acts: [APPROVED, CANCELLED], held: '2026-10-16T03:45:00.000Z' });
    for (let i = 0; i < 10; i++) recordFeed(ROOT, new Map([['r-1', acts]]), { at: AT, memo });
    assert.deepEqual(
      [...said('Approved'), ...said('CancelAsked'), ...said('HoldPut')],
      [
        {
          run: 'r-1',
          step: 'plan',
          word: 'approved',
          note: 'try 1 · at 2026-10-16T03:00:00.000Z',
          try: 1,
          type: 'Normal',
          source: 'person',
          waits: undefined,
        },
        {
          run: 'r-1',
          step: undefined,
          word: 'cancel asked',
          note: 'at 2026-10-16T03:30:00.000Z',
          try: undefined,
          type: 'Normal',
          source: 'person',
          waits: undefined,
        },
        {
          run: 'r-1',
          step: undefined,
          word: 'hold put',
          note: 'since 2026-10-16T03:45:00.000Z',
          try: undefined,
          type: 'Normal',
          source: 'person',
          waits: undefined,
        },
      ],
      "each of a person's three acts is one line, the person's deed, over ten passes that read the same record",
    );
    assert.equal(
      lines().find((l) => l.reason === 'Approved')!.message,
      'approved · try 1 · at 2026-10-16T03:00:00.000Z',
      'and what a person reads of it is the word and its note',
    );

    const restarted = freshFeedMemo();
    for (let i = 0; i < 3; i++) recordFeed(ROOT, new Map([['r-1', acts]]), { at: AT, memo: restarted });
    assert.equal(
      [...said('Approved'), ...said('CancelAsked'), ...said('HoldPut')].length,
      3,
      'a daemon with no fold reads the feed and writes none of them again',
    );
  });
  test("a person's act says who acted where the record says, and who acted is no part of what counts it", () => {
    emptyStore();
    const memo = freshFeedMemo();
    const person = { kind: 'user', user: 'owner', token: 'laptop' } as const;
    const agent = { kind: 'agent', agent: 'operator', token: 'ops' } as const;
    const acts = withOnce({
      acts: [
        { ...APPROVED, actor: person },
        { ...CANCELLED, actor: agent },
      ],
      held: '2026-10-16T03:45:00.000Z',
    });
    for (let i = 0; i < 3; i++) recordFeed(ROOT, new Map([['r-1', { ...acts, holder: person }]]), { at: AT, memo });
    assert.deepEqual([...said('Approved'), ...said('CancelAsked'), ...said('HoldPut')].length, 3, 'one line per act over three passes');
    assert.deepEqual(
      ['Approved', 'CancelAsked', 'HoldPut'].map((reason) => lines().find((l) => l.reason === reason)?.actor),
      [person, agent, person],
      'each line carries who acted',
    );
    recordFeed(ROOT, new Map([['r-1', withOnce({ acts: [APPROVED, CANCELLED], held: '2026-10-16T03:45:00.000Z' })]]), {
      at: AT,
      memo: freshFeedMemo(),
    });
    assert.equal(
      [...said('Approved'), ...said('CancelAsked'), ...said('HoldPut')].length,
      3,
      'the same acts read with no actor are the occurrences already said, and a restarted daemon writes none again',
    );
  });
  test('a second act of the same kind gets its own line: the try an approval opens is part of what counts it', () => {
    emptyStore();
    const memo = freshFeedMemo();
    const first = { acts: [APPROVED] };
    recordFeed(ROOT, new Map([['r-1', withOnce(first)]]), { at: AT, memo });
    const again = { run: 'r-1', step: 'plan', word: 'approved', note: 'try 2 · at 2026-10-16T05:00:00.000Z', try: 2 };
    for (let i = 0; i < 3; i++) recordFeed(ROOT, new Map([['r-1', withOnce({ acts: [APPROVED, again] })]]), { at: AT, memo });
    assert.deepEqual(
      said('Approved').map((l) => [l.try, l.note]),
      [
        [1, 'try 1 · at 2026-10-16T03:00:00.000Z'],
        [2, 'try 2 · at 2026-10-16T05:00:00.000Z'],
      ],
      'a step approved again on a later try says so once more, and the first approval is not repeated',
    );
  });
  test('a hold a person lifted by hand says so once, read off the put the feed holds and the hold the record no longer has', () => {
    emptyStore();
    const memo = freshFeedMemo();
    const put = '2026-10-16T03:45:00.000Z';
    const none = { acts: [] };
    for (let i = 0; i < 2; i++) recordFeed(ROOT, new Map([['r-1', withOnce({ ...none, held: put })]]), { at: AT, memo });
    assert.equal(said('HoldLifted').length, 0, 'while the hold stands, no lift is due');
    for (let i = 0; i < 10; i++) recordFeed(ROOT, new Map([['r-1', withOnce(none)]]), { at: AT, memo });
    assert.deepEqual(
      said('HoldLifted'),
      [
        {
          run: 'r-1',
          step: undefined,
          word: 'hold lifted',
          note: `since ${put}`,
          try: undefined,
          type: 'Normal',
          source: 'person',
          waits: undefined,
        },
      ],
      "a hold gone with no pass having lifted it is the person's deed, said exactly once over ten passes after it",
    );

    const again = '2026-10-16T06:00:00.000Z';
    for (let i = 0; i < 2; i++) recordFeed(ROOT, new Map([['r-1', withOnce({ ...none, held: again })]]), { at: AT, memo });
    for (let i = 0; i < 5; i++) recordFeed(ROOT, new Map([['r-1', withOnce(none)]]), { at: AT, memo });
    assert.deepEqual(
      [said('HoldPut').map((l) => l.note), said('HoldLifted').map((l) => l.note)],
      [
        [`since ${put}`, `since ${again}`],
        [`since ${put}`, `since ${again}`],
      ],
      'a hold put, lifted, put and lifted again is two puts and two lifts, each told apart by the moment its hold was put',
    );
    const restarted = freshFeedMemo();
    for (let i = 0; i < 3; i++) recordFeed(ROOT, new Map([['r-1', withOnce(none)]]), { at: AT, memo: restarted });
    assert.equal(said('HoldLifted').length, 2, 'and a daemon with no fold writes neither lift a second time');
  });
  test('a hold lifted by hand says who lifted it where the lift left that beside the run, and a lift of another hold names nobody', () => {
    emptyStore();
    const memo = freshFeedMemo();
    const [first, second] = ['2026-10-16T03:45:00.000Z', '2026-10-16T06:00:00.000Z'];
    const agent = { kind: 'agent', agent: 'operator', token: 'ops' } as const;
    recordFeed(ROOT, new Map([['r-1', withOnce({ acts: [], held: first })]]), { at: AT, memo });
    for (let i = 0; i < 3; i++)
      recordFeed(ROOT, new Map([['r-1', withOnce({ acts: [], unheld: { since: first, actor: agent } })]]), { at: AT, memo });
    recordFeed(ROOT, new Map([['r-1', withOnce({ acts: [], held: second, unheld: { since: first, actor: agent } })]]), { at: AT, memo });
    for (let i = 0; i < 3; i++)
      recordFeed(ROOT, new Map([['r-1', withOnce({ acts: [], unheld: { since: first, actor: agent } })]]), { at: AT, memo });
    assert.deepEqual(
      lines()
        .filter((l) => l.reason === 'HoldLifted')
        .map((l) => [l.note, l.actor, l.source]),
      [
        [`since ${first}`, agent, 'person'],
        [`since ${second}`, undefined, 'person'],
      ],
      'the lift of the hold the receipt names carries its caller; the second hold, lifted with no receipt of its own, names nobody',
    );
  });
  test('an assignee says its put once while it stands, and its end once by the receipt beside the run: given back, ran out, or ended', () => {
    emptyStore();
    const memo = freshFeedMemo();
    const agent = { kind: 'agent', agent: 'operator', token: 'ops' } as const;
    const [first, second, third] = ['2026-10-16T03:45:00.000Z', '2026-10-16T05:00:00.000Z', '2026-10-16T06:00:00.000Z'];
    const pass = (once: Partial<Pick<FeedWords, 'assignee' | 'unassigned'>>, times = 3) => {
      for (let i = 0; i < times; i++) recordFeed(ROOT, new Map([['r-1', withOnce({ acts: [], ...once })]]), { at: AT, memo });
    };
    pass({ assignee: { at: first, actor: agent } });
    assert.equal(said('AssigneeGivenBack').length + said('AssigneeLapsed').length, 0, 'while it stands, no end is due');
    pass({ unassigned: { since: first, how: 'given-back', actor: agent } });
    pass({ assignee: { at: second } });
    pass({ unassigned: { since: second, how: 'lapsed' } });
    pass({ assignee: { at: third } });
    pass({ unassigned: { since: third, how: 'ended' } });
    assert.deepEqual(
      lines()
        .filter((l) => l.reason?.startsWith('Assignee'))
        .map((l) => [l.reason, l.word, l.note, l.source, l.actor]),
      [
        ['AssigneePut', 'assigned', `since ${first}`, 'person', agent],
        ['AssigneeGivenBack', 'given back', `since ${first}`, 'person', agent],
        ['AssigneePut', 'assigned', `since ${second}`, 'person', undefined],
        ['AssigneeLapsed', 'assignee ran out', `since ${second}`, 'tick', undefined],
        ['AssigneePut', 'assigned', `since ${third}`, 'person', undefined],
        ['AssigneeGivenBack', 'given back', `since ${third}`, 'tick', undefined],
      ],
      'three assignees, each put and ended exactly once over three passes apiece, told apart by the moment each was put',
    );
    const restarted = freshFeedMemo();
    for (let i = 0; i < 3; i++) recordFeed(ROOT, new Map([['r-1', withOnce({ acts: [] })]]), { at: AT, memo: restarted });
    assert.equal(lines().filter((l) => l.reason?.startsWith('Assignee')).length, 6, 'and a daemon with no fold writes none a second time');
  });
  test("a hold the tick lifted itself is the tick's deed, not the person's — the pass that lifted it is the only thing that knows", () => {
    emptyStore();
    const memo = freshFeedMemo();
    const put = '2026-10-16T03:45:00.000Z';
    recordFeed(ROOT, new Map([['r-1', withOnce({ acts: [], held: put })]]), { at: AT, memo });
    for (let i = 0; i < 10; i++) recordFeed(ROOT, new Map([['r-1', withOnce({ acts: [], lifted: put })]]), { at: AT, memo });
    assert.deepEqual(
      said('HoldLifted'),
      [
        {
          run: 'r-1',
          step: undefined,
          word: 'hold lifted',
          note: `since ${put}`,
          try: undefined,
          type: 'Normal',
          source: 'tick',
          waits: undefined,
        },
      ],
      "one line, sourced tick: the pass's own offer and the absence rule's are one occurrence, so the absence rule adds none",
    );
  });
  test("a hold the pass lifted on the very pass that read it still says the person's put, not the lift alone", () => {
    emptyStore();
    const memo = freshFeedMemo();
    const put = '2026-10-16T03:45:00.000Z';
    for (let i = 0; i < 10; i++) recordFeed(ROOT, new Map([['r-1', withOnce({ acts: [], lifted: put })]]), { at: AT, memo });
    assert.deepEqual(
      [...said('HoldPut'), ...said('HoldLifted')].map((l) => [l.word, l.note, l.source]),
      [
        ['hold put', `since ${put}`, 'person'],
        ['hold lifted', `since ${put}`, 'tick'],
      ],
      "liftHold takes the hold off the record before the pass is worded, so a pass that reads one and lifts it sees only its lift: the person's own nemia hold must not lose its line there, and neither is said twice over ten passes",
    );
  });
  describe("the store's pause says its put once while it stands and its lift once it is gone, each a person's, read off the feed", () => {
    let memo!: import('./feed.ts').FeedMemo;
    beforeAll(() => {
      emptyStore();
      memo = freshFeedMemo();
    });
    const put = '2026-10-16T03:45:00.000Z';
    const again = '2026-10-16T06:00:00.000Z';
    const why = 'need to put the laptop on sleep';
    const pass = (pause: FeedPause, m = memo) => recordFeed(ROOT, new Map(), { at: AT, memo: m, pause });
    const words = () => storeLines().map((l) => [l.word, l.note]);
    const told = () => storeLines().map((l) => [l.by, l.why, l.message]);
    test('a pause that stands is one put over many passes, saying who put it and why beside its note', () => {
      for (let i = 0; i < 10; i++) pass({ at: put, by: 'yrnd1', why });
      assert.deepEqual(words(), [['store paused', `since ${put}`]]);
      assert.deepEqual(told(), [['yrnd1', why, `store paused by yrnd1 · ${why}`]]);
      assert.deepEqual(
        storeLines().map((l) => [l.involved, l.reason, l.type, l.source, l.waits, l.labels]),
        [[{ kind: 'Store', name: 'store' }, 'StorePaused', 'Normal', 'person', undefined, {}]],
        "about the store, a person's deed, waiting on nobody, of no run",
      );
    });
    test('a daemon with no fold writes the standing put neither again nor never', () => {
      for (let i = 0; i < 3; i++) pass({ at: put, by: 'yrnd1', why }, freshFeedMemo());
      assert.equal(storeLines().length, 1);
    });
    test('a pause gone is one lift, sourced person, the put read back off the feed', () => {
      for (let i = 0; i < 10; i++) pass(null);
      assert.deepEqual(words(), [
        ['store paused', `since ${put}`],
        ['store resumed', `since ${put}`],
      ]);
      assert.equal(storeLines()[1].source, 'person', 'only nemia resume takes the pause away');
      assert.deepEqual(told()[1], [undefined, undefined, `store resumed · since ${put}`], 'the lift is worded as it was');
    });
    test('a pause put again, by hand with no why, is a second put and a second lift, told apart by its moment', () => {
      for (let i = 0; i < 3; i++) pass({ at: again, by: 'ann' });
      for (let i = 0; i < 3; i++) pass(null);
      for (let i = 0; i < 3; i++) pass(null, freshFeedMemo());
      assert.deepEqual(words(), [
        ['store paused', `since ${put}`],
        ['store resumed', `since ${put}`],
        ['store paused', `since ${again}`],
        ['store resumed', `since ${again}`],
      ]);
      assert.deepEqual(told()[2], ['ann', undefined, 'store paused by ann'], 'a pause with no why says who alone');
    });
    test('a pause whose file names nobody and gives no why reads as it always did', () => {
      const bare = '2026-10-16T06:30:00.000Z';
      pass({ at: bare, by: '' });
      assert.deepEqual(told().at(-1), [undefined, undefined, `store paused · since ${bare}`]);
      pass(null);
    });
    test('a pause lifted by a caller the api resolved says who lifted it, paired by the moment of the pause it lifted', () => {
      const lifted = '2026-10-16T05:00:00.000Z';
      const person = { kind: 'user', user: 'owner', token: 'laptop' } as const;
      pass({ at: lifted, by: 'yrnd1' });
      for (let i = 0; i < 3; i++) recordFeed(ROOT, new Map(), { at: AT, memo, pause: null, resumed: { since: lifted, actor: person } });
      const [put, lift] = storeLines().slice(-2);
      assert.deepEqual(
        [put?.word, put?.actor, lift?.word, lift?.note, lift?.actor],
        ['store paused', undefined, 'store resumed', `since ${lifted}`, person],
        'the lift names its caller, once over three passes',
      );
    });
    test('a caller that read no pause says nothing of the store, however the feed stands', () => {
      pass({ at: '2026-10-16T07:00:00.000Z' });
      const before = storeLines().length;
      recordFeed(ROOT, new Map(), { at: AT, memo });
      recordFeed(ROOT, new Map(), { at: AT, memo: freshFeedMemo() });
      assert.equal(storeLines().length, before, 'no absence is read where nobody looked');
    });
  });
  describe("a factory's level is one line of the store each time its level in force changes, labelled with the factory, read off the feed", () => {
    let memo!: import('./feed.ts').FeedMemo;
    let at!: number;
    let until!: string;
    let RAISED!: FactoryLevelFile;
    beforeAll(() => {
      emptyStore();
      memo = freshFeedMemo();
      at = Date.parse(AT);
      until = new Date(at + 3_600_000).toISOString();
      RAISED = { level: 'semi-auto', since: AT, raise: { level: 'auto', until } };
    });
    const row = (factory: string, file: FactoryLevelFile | undefined, when = at) => factoryLevelOf(factory, file, 'manual', when);
    const pass = (levels: FactoryLevel[], m = memo) => recordFeed(ROOT, new Map(), { at: AT, memo: m, levels });
    const said = () => storeLines().map((l) => [l.labels?.factory, l.note]);
    const AUTO: FactoryLevelFile = { level: 'auto', since: AT };
    test('a factory at manual the feed has said nothing of is never said; one above it is said once over many passes', () => {
      for (let i = 0; i < 5; i++) pass([row('default', undefined), row('quiet', undefined), row('acme', AUTO)]);
      assert.deepEqual(said(), [['acme', 'acme is at auto']]);
      assert.deepEqual(
        storeLines().map((l) => [l.involved, l.reason, l.type, l.source, l.waits, l.labels]),
        [[{ kind: 'Store', name: 'store' }, 'LevelChanged', 'Normal', 'person', undefined, { factory: 'acme' }]],
        "about the store, a person's deed, waiting on nobody, labelled with its factory alone",
      );
      assert.ok(storeLines()[0]?.message?.includes('acme is at auto'), 'what a person reads says the level');
    });
    test('a raise is said with its end, and its end passing, which nobody writes, is said as the level it fell back to', () => {
      pass([row('acme', RAISED)]);
      pass([row('acme', RAISED, at + 3_599_999)]);
      pass([row('acme', RAISED, at + 3_600_000)]);
      assert.deepEqual(said().slice(1), [
        ['acme', `acme is at auto until ${until}, then semi-auto`],
        ['acme', 'acme is at semi-auto'],
      ]);
    });
    test('a level set back to one said before is a change, said again: a standing word, never a one-shot counted by note', () => {
      pass([row('acme', AUTO)]);
      pass([row('acme', undefined)]);
      assert.deepEqual(said().slice(3), [
        ['acme', 'acme is at auto'],
        ['acme', 'acme is at manual'],
      ]);
    });
    test('a daemon with no fold says no level again', () => {
      for (let i = 0; i < 3; i++) pass([row('acme', undefined), row('quiet', undefined)], freshFeedMemo());
      assert.equal(storeLines().length, 5);
    });
    test('a caller that read no levels says nothing of them, however the feed stands', () => {
      recordFeed(ROOT, new Map(), { at: AT, memo });
      recordFeed(ROOT, new Map(), { at: AT, memo: freshFeedMemo() });
      assert.equal(storeLines().length, 5, 'no level is read where nobody looked');
    });
    test('a level line naming no factory is no word the fold keeps', () => {
      const fold = foldFeed(freshFold(), [
        upgraded({ at: AT, store: 'store', word: 'level changed', note: 'is at auto', involved: { kind: 'Store', name: 'store' } }),
      ]);
      assert.deepEqual([...fold.said.keys()], []);
    });
  });
  describe("a factory's conflicts are one line when its ConflictsPending condition turns True and one when it turns back, read off the feed", () => {
    let memo!: import('./feed.ts').FeedMemo;
    beforeAll(() => {
      emptyStore();
      memo = freshFeedMemo();
    });
    const pass = (conflicts: FeedConflicts, m = memo) => recordFeed(ROOT, new Map(), { at: AT, memo: m, conflicts });
    const said = () => factoryLines().map((l) => [l.factory, l.reason]);
    const NOTE = 'one-waits';
    const PENDING = { factory: 'acme', pending: true, message: NOTE };
    const SETTLED = { factory: 'acme', pending: false, message: 'merged' };
    test('a factory whose conflicts are pending is said once over many passes; one with none pending is never said', () => {
      for (let i = 0; i < 5; i++) pass([PENDING, { factory: 'quiet', pending: false }]);
      assert.deepEqual(said(), [['acme', 'ConflictsPending']]);
      assert.deepEqual(
        factoryLines().map((l) => [l.involved, l.type, l.source, l.waits, l.labels, l.note]),
        [[{ kind: 'Factory', name: 'acme' }, 'Normal', 'tick', undefined, { factory: 'acme' }, NOTE]],
        "about the factory, the tick's, waiting on nobody by the table, labelled with its factory, its note the condition's own text",
      );
      assert.equal(storeLines().length, 0, "no line of the store's");
    });
    test('its message reworded, as a choice made for one conflict of several rewords it, owes no line', () => {
      pass([{ ...PENDING, message: 'one-of-two-waits' }]);
      assert.equal(factoryLines().length, 1);
    });
    test('a daemon with no fold says it no second time', () => {
      for (let i = 0; i < 3; i++) pass([PENDING], freshFeedMemo());
      assert.equal(factoryLines().length, 1);
    });
    test('turned back to False it is said settled once, and a restarted daemon says it no second time', () => {
      for (let i = 0; i < 3; i++) pass([SETTLED]);
      pass([SETTLED], freshFeedMemo());
      assert.deepEqual(said().slice(1), [['acme', 'ConflictsSettled']]);
    });
    test('pending again after settled is said again: a standing word, never a one-shot', () => {
      pass([PENDING]);
      pass([PENDING]);
      assert.deepEqual(said().slice(2), [['acme', 'ConflictsPending']]);
    });
    test('a caller that read no conflicts says nothing of them, however the feed stands', () => {
      recordFeed(ROOT, new Map(), { at: AT, memo });
      recordFeed(ROOT, new Map(), { at: AT, memo: freshFeedMemo() });
      assert.equal(factoryLines().length, 3);
    });
    test("a factory's line is no run's, and a run's removed forgets none of it", () => {
      const fold = foldFeed(freshFold(), readFeed(ROOT, 0).lines);
      assert.deepEqual([...fold.said.keys()], ['Conflicts/acme']);
      assert.ok(factoryLines().every((l) => !isRunLine(l) && !isStoreLine(l)));
    });
  });
  describe("the store's readiness is one NotReady line while a piece a run waits on is missing and one Ready line once it is met, read off the feed", () => {
    let memo!: import('./feed.ts').FeedMemo;
    beforeAll(() => {
      emptyStore();
      memo = freshFeedMemo();
    });
    const pass = (readiness: FeedReadiness, m = memo) => recordFeed(ROOT, new Map(), { at: AT, memo: m, readiness });
    const said = () => storeLines().map((l) => l.reason);
    const fix = (need: string) => ({ message: `start ${need}`, command: `nemia doctor fix ${need} --factory nemia`, startable: true });
    const mise: ReadinessPiece = {
      name: 'mise',
      area: 'workflow',
      state: 'missing',
      message: 'mise is not installed',
      fixes: [fix('mise')],
      factory: 'nemia',
      workflow: 'quick',
      cost: 'run',
    };
    const toolchain: ReadinessPiece = { ...mise, name: 'repository-toolchain', fixes: [fix('repository-toolchain')] };
    const linger: ReadinessPiece = {
      name: 'linger',
      area: 'service',
      state: 'missing',
      message: 'stops at logout',
      fixes: [],
      cost: 'server',
    };
    const met = (piece: ReadinessPiece) => ({ ...piece, state: 'met', fixes: [] }) satisfies ReadinessPiece;
    test('a read with a missing piece a run waits on writes one NotReady line, naming each piece and its fix; a second pass none', () => {
      pass({ pieces: [mise, toolchain, linger] });
      pass({ pieces: [mise, toolchain, linger] });
      assert.deepEqual(said(), ['NotReady']);
      const [line] = storeLines();
      assert.deepEqual(
        [line.involved, line.type, line.source, line.waits, line.labels],
        [{ kind: 'Store', name: 'store' }, 'Warning', 'tick', undefined, {}],
      );
      for (const named of [
        'mise',
        'repository-toolchain',
        'nemia doctor fix mise --factory nemia',
        'nemia doctor fix repository-toolchain',
      ])
        assert.ok(line.note?.includes(named), `${named} in ${line.note}`);
      assert.ok(!line.note?.includes('linger'), 'linger keeps the server alone');
    });
    test('a daemon with no fold says it no second time while it still holds', () => {
      pass({ pieces: [mise, toolchain] }, freshFeedMemo());
      assert.deepEqual(said(), ['NotReady']);
    });
    test('one of the two met moves what is missing, and is said again, naming the one left', () => {
      pass({ pieces: [met(mise), toolchain] });
      assert.deepEqual(said(), ['NotReady', 'NotReady']);
      assert.ok(!storeLines()[1].note?.includes('mise:'), storeLines()[1].note);
    });
    test('every piece a run waits on met writes one Ready line, a missing server piece notwithstanding, and no second', () => {
      pass({ pieces: [met(mise), met(toolchain), linger] });
      pass({ pieces: [met(mise), met(toolchain), linger] });
      pass({ pieces: [met(mise), met(toolchain)] }, freshFeedMemo());
      assert.deepEqual(said(), ['NotReady', 'NotReady', 'Ready']);
      assert.equal(storeLines()[2].type, 'Normal');
    });
    test('a caller that read no readiness says nothing of it, and a store the feed never called not ready is never said ready', () => {
      recordFeed(ROOT, new Map(), { at: AT, memo });
      emptyStore();
      pass({ pieces: [met(mise)] }, freshFeedMemo());
      assert.deepEqual(said(), []);
    });
  });
  describe("her session's definition is one NemiaOutdated line while it runs an older one and one NemiaCurrent line once it does not, read off the feed", () => {
    let memo!: import('./feed.ts').FeedMemo;
    beforeAll(() => {
      emptyStore();
      memo = freshFeedMemo();
    });
    const pass = (outdated: boolean, m = memo) => recordFeed(ROOT, new Map(), { at: AT, memo: m, nemia: { outdated } });
    const said = () => storeLines().map((l) => l.reason);
    test('an outdated read writes one line, a second pass none, and a restarted daemon none', () => {
      pass(true);
      pass(true);
      pass(true, freshFeedMemo());
      assert.deepEqual(said(), ['NemiaOutdated']);
      const [line] = storeLines();
      assert.deepEqual([line.involved, line.type, line.source], [{ kind: 'Store', name: 'store' }, 'Normal', 'tick']);
    });
    test('a read that is current writes one line after it, and no second', () => {
      pass(false);
      pass(false, freshFeedMemo());
      assert.deepEqual(said(), ['NemiaOutdated', 'NemiaCurrent']);
    });
    test('a session the feed never called behind is never said current, and a caller that read none says nothing', () => {
      emptyStore();
      pass(false, freshFeedMemo());
      recordFeed(ROOT, new Map(), { at: AT, memo: freshFeedMemo() });
      assert.deepEqual(said(), []);
    });
  });
  test('each fault the runtime journalled is one line per occurrence, and neither waits on a person', () => {
    emptyStore();
    const memo = freshFeedMemo();
    const faults = [
      { run: 'r-1', step: 'plan', word: 'nothing started', note: 'try 1', try: 1 },
      { run: 'r-1', step: 'plan', word: 'session lost', note: 'try 1', try: 1 },
      { run: 'r-1', step: 'plan', word: 'session lost', note: 'try 1', try: 1 },
    ];
    for (let i = 0; i < 10; i++) recordFeed(ROOT, new Map([['r-1', withOnce({ acts: [], faults })]]), { at: AT, memo });
    assert.deepEqual(
      [...said('SpawnFailed'), ...said('SessionLost')],
      [
        { run: 'r-1', step: 'plan', word: 'nothing started', note: 'try 1', try: 1, type: 'Warning', source: 'runtime', waits: undefined },
        { run: 'r-1', step: 'plan', word: 'session lost', note: 'try 1', try: 1, type: 'Warning', source: 'runtime', waits: undefined },
        { run: 'r-1', step: 'plan', word: 'session lost', note: 'try 1', try: 1, type: 'Warning', source: 'runtime', waits: undefined },
      ],
      'two attempts of one try lost are two lines and the spawn refused is a third, each the runtime telling us and waking nobody',
    );
    const restarted = freshFeedMemo();
    for (let i = 0; i < 3; i++) recordFeed(ROOT, new Map([['r-1', withOnce({ acts: [], faults })]]), { at: AT, memo: restarted });
    assert.equal([...said('SpawnFailed'), ...said('SessionLost')].length, 3, 'and a daemon with no fold writes none of them again');
    for (let i = 0; i < 2; i++)
      recordFeed(ROOT, new Map([['r-1', withOnce({ acts: [], faults: [...faults, faults[1]] })]]), { at: AT, memo: restarted });
    assert.equal(said('SessionLost').length, 3, 'nor misses a third attempt lost');
  });
  test('REFUSED: a one-shot holds no entry in the fold — the step says its own word once, however many denials it carries', () => {
    emptyStore();
    const memo = freshFeedMemo();
    const at = '2026-10-16T04:00:00.000Z';
    const denied = { step: 'plan', try: 1, call: 'Bash(git push)' };
    const state = () =>
      lines()
        .filter((l) => l.step === 'plan' && l.reason !== 'ToolDenied')
        .map((l) => l.word);
    for (let i = 0; i < 3; i++) recordFeed(ROOT, new Map([['r-1', atWork([denied])]]), { at, memo });
    assert.deepEqual(state(), ['running'], "the step's word is said once");
    const done = { ...atWork([denied]), steps: [{ name: 'plan', word: 'unverified · done' }] };
    for (let i = 0; i < 10; i++) recordFeed(ROOT, new Map([['r-1', done]]), { at, memo });
    assert.deepEqual(state(), ['running', 'unverified · done'], 'and its next word once — never again on every pass');
    assert.equal(shots().length, 1, 'and its denial stays one line');
  });
});

test('the cursor never passes a partial line: a line being written is not read, nor stepped over, and is read once it ends', () => {
  emptyStore();
  const whole = JSON.stringify({ at: '2026-09-22T10:00:00.000Z', run: 'r-a', word: 'running' });
  const next = JSON.stringify({ at: '2026-09-22T10:00:04.000Z', run: 'r-a', step: 'plan', word: 'pending' });
  fs.writeFileSync(FEED, `${whole}\n${next.slice(0, 20)}`);

  const first = readFeed(ROOT, 0);
  assert.deepEqual(
    first.lines.map((l) => l.word),
    ['running'],
  );
  assert.equal(first.cursor, Buffer.byteLength(whole) + 1, 'the cursor stops where the partial line starts');
  assert.deepEqual(
    readFeed(ROOT, first.cursor),
    { lines: [], cursor: first.cursor },
    'and reading from there again reads nothing, and moves nothing',
  );

  fs.appendFileSync(FEED, `${next.slice(20)}\n`);
  const second = readFeed(ROOT, first.cursor);
  assert.deepEqual(
    second.lines.map((l) => l.word),
    ['pending'],
    'the line is read once it ends',
  );
  assert.equal(second.cursor, size());
});

describe('readFeed reads every line whose fields are text, whatever its writer signed of it, and the lines after one that is not', () => {
  test('a line whose step or note is not text is read by nobody, and the lines after it are read', () => {
    emptyStore();
    const at = '2026-09-22T10:00:00.000Z';
    const bad = [
      { at, run: 'r-a', step: 3, word: 'running' },
      { at, run: 'r-a', word: 'blocked', note: { needs: 'a key' } },
    ];
    const good = { at, run: 'r-a', step: 'plan', word: 'pending', note: 'waits on you' };
    fs.writeFileSync(FEED, [...bad, good].map((l) => `${JSON.stringify(l)}\n`).join(''));
    const read = readFeed(ROOT, 0);
    assert.deepEqual(read.lines, [upgraded(good)], 'the one line that reads is read, upgraded to a v1 signal');
    assert.equal(read.cursor, size());
  });
  test('a v1 line only half signed is read all the same, and every key it lacks is filled in from its word and its note', () => {
    emptyStore();
    const at = '2026-09-22T10:00:00.000Z';
    const half = [
      { at, run: 'r-a', step: 'plan', word: 'awaiting approval', involved: { kind: 'Step', name: 'r-a/plan' } },
      { at, run: 'r-a', step: 'plan', word: 'denied: Bash(ls)', note: 'try 1', call: 'Bash(ls)' },
      { at, run: 'r-a', word: 'running', reason: 'ReasonANewerNemiaNamed', apiVersion: 'nemia/v2' },
    ];
    fs.writeFileSync(FEED, half.map((l) => `${JSON.stringify(l)}\n`).join(''));
    const read = readFeed(ROOT, 0).lines;
    assert.equal(read.length, 3, 'no line is dropped for a key it lacks, or for one this nemia does not know');
    assert.deepEqual(
      { reason: read[0].reason, waits: read[0].waits, source: read[0].source },
      { reason: 'AwaitingApproval', waits: 'person', source: 'tick' },
      'a line with an involved and no reason is read by its word',
    );
    assert.deepEqual(
      { reason: read[1].reason, call: read[1].call, try: read[1].try, source: read[1].source },
      { reason: 'ToolDenied', call: 'Bash(ls)', try: undefined, source: 'runtime' },
      'a one-shot with no try is a one-shot, and the try it lacks is not invented',
    );
    assert.equal(read[2].reason, 'ReasonANewerNemiaNamed', 'a line a newer nemia signed is passed on as its writer judged it');
    const fold = foldFeed(freshFold(), read);
    assert.deepEqual([...fold.said.keys()], ['Step/r-a/plan', 'Run/r-a'], 'and the fold reads each by what it is about');
    assert.deepEqual(
      [...fold.shots.entries()],
      [['ToolDenied Step/r-a/plan#0#try 1', 1]],
      'the one-shot is counted under its reason, what it is about, the try it lacks and the note that tells it from another',
    );
  });
});

test(
  'a watch hands each line on with its own cursor: the byte after it, in bytes not characters, where a reader resumes with the lines after it and no other',
  WAITED,
  async (t) => {
    emptyStore();
    const line = (run: string, word: string, note?: string) =>
      JSON.stringify({ at: '2026-09-22T10:00:00.000Z', run, word, ...(note ? { note } : {}) });
    fs.writeFileSync(
      FEED,
      [
        line('r-a', 'running'),
        line('r-a', 'awaiting approval', 'round 2 — asked — approve it'),
        '{"at":"2026-09-22T10:00:00.000Z","run":"r-torn","wo',
        line('r-b', 'running'),
        line('r-a', 'done'),
      ]
        .map((l) => `${l}\n`)
        .join(''),
    );
    const whole = readFeed(ROOT, 0);
    assert.equal(
      whole.lines.length,
      4,
      'a note of three-byte dashes, then a line a writer died in, ended by the next: its bytes move the cursor and it is handed on to nobody',
    );

    const got: { line: FeedLine; cursor: number }[] = [];
    const arrived = bell();
    const watch = watchFeed(ROOT, {
      intervalMs: 20,
      onLine: (l, cursor) => {
        got.push({ line: l, cursor });
        arrived.ring();
      },
    });
    try {
      await until(
        t,
        () => got.length >= whole.lines.length,
        () => `all ${whole.lines.length} lines handed by the watch; it handed ${got.length}`,
        { bell: arrived },
      );
    } finally {
      watch.stop();
    }

    assert.deepEqual(
      got.map((g) => g.line),
      whole.lines,
      'every line, once, in order',
    );
    for (const [i, { cursor }] of got.entries()) {
      assert.equal(feedCursorRefusal(ROOT, cursor), undefined, `line ${i}'s cursor is one the feed takes`);
      assert.deepEqual(readFeed(ROOT, cursor).lines, whole.lines.slice(i + 1), `from line ${i}'s cursor, the lines after it and no other`);
    }
    assert.equal(got.at(-1)!.cursor, whole.cursor, "the last line's cursor is the end a read hands out");
    assert.equal(
      got[2].cursor - got[1].cursor > Buffer.byteLength(line('r-b', 'running')) + 1,
      true,
      "the torn line's bytes are counted into the next line's cursor",
    );
  },
);

test(
  "a feed that goes between a watch's stat of it and the read after it is said as the cut it is, never as a cursor past its end",
  WAITED,
  async (t) => {
    emptyStore();
    const line = JSON.stringify({ at: '2026-09-22T10:00:00.000Z', run: 'r-a', word: 'running' });
    fs.writeFileSync(FEED, `${line}\n${line}\n`);
    const from = size();
    const cuts: string[] = [];
    const errors: string[] = [];
    const said = bell();
    const open = fs.openSync;
    let opens = 0;
    // oxlint-disable-next-line landmines-testing/no-test-doubles -- the feed removed between two opens: a race no seam gives
    vi.spyOn(fs, 'openSync').mockImplementation(((file: fs.PathLike, flags: string) => {
      const fd = open(file, flags);
      if (String(file) === FEED && ++opens === 2) fs.rmSync(FEED, { force: true });
      return fd;
    }) as typeof fs.openSync);
    const watch = watchFeed(ROOT, {
      from,
      intervalMs: 20,
      onLine: () => {},
      onCut: (cut) => {
        cuts.push(cut);
        said.ring();
      },
      onError: (err) => {
        errors.push((err as Error).message ?? String(err));
        said.ring();
      },
    });
    try {
      await until(t, () => cuts.length + errors.length > 0, 'the feed gone under the beat said', { bell: said });
    } finally {
      watch.stop();
    }
    assert.deepEqual(errors, [], 'a watch following never says a cursor-by-hand refusal');
    assert.equal(cuts.length, 1, 'the cut is said once');
    assert.match(
      cuts[0],
      /^the feed was deleted under this watch at cursor \d+/,
      'there at the stat of the beat and gone at the read after it: the deletion, not a cursor past the end',
    );
  },
);

test(
  'REFUSED: a watch not told what to do about a cut feed refuses to read it, on every beat — the api ends its stream on that',
  WAITED,
  async (t) => {
    emptyStore();
    const line = JSON.stringify({ at: '2026-09-22T10:00:00.000Z', run: 'r-a', word: 'running' });
    fs.writeFileSync(FEED, `${line}\n${line}\n`);
    const errors: Error[] = [];
    const refused = bell();
    const watch = watchFeed(ROOT, {
      from: size(),
      intervalMs: 20,
      onLine: () => {},
      onError: (e) => {
        errors.push(e as Error);
        refused.ring();
      },
    });
    try {
      fs.truncateSync(FEED, 0);
      await until(
        t,
        () => errors.length >= 2,
        () => `the cut feed refused on two beats; refused ${errors.length} times`,
        { bell: refused },
      );
      assert.ok(errors.every(refusedWith(/is past the end of the feed/)), errors.map((e) => e.message).join('\n'));
    } finally {
      watch.stop();
    }
  },
);

test(
  'a watch says each read that works, before the lines it found and whether or not it found any, and no read that fails',
  WAITED,
  async (t) => {
    if (process.getuid?.() === 0) return t.skip('a mode of 000 does not keep root from reading');
    emptyStore();
    fs.writeFileSync(FEED, `${JSON.stringify({ at: '2026-09-22T10:00:00.000Z', run: 'r-a', word: 'running' })}\n`);
    const said: string[] = [];
    const spoke = bell();
    const heard = (ok: () => boolean, what: string) =>
      until(t, ok, () => `${what}; the watch said ${said.join(', ') || 'nothing'}`, { bell: spoke });
    const count = (word: string) => said.filter((w) => w === word).length;
    const watch = watchFeed(ROOT, {
      intervalMs: 20,
      onLine: () => {
        said.push('line');
        spoke.ring();
      },
      onRead: () => {
        said.push('read');
        spoke.ring();
      },
      onError: () => {
        said.push('error');
        spoke.ring();
      },
    });
    try {
      await heard(() => count('read') >= 4, 'reads that find nothing are said too');
      assert.deepEqual(said.slice(0, 2), ['read', 'line'], 'the read, then the line it found');
      assert.equal(count('line'), 1);

      fs.chmodSync(FEED, 0o000);
      try {
        await heard(() => count('error') >= 1, 'a read that fails goes to onError');
        const at = said.lastIndexOf('error');
        await heard(() => said.slice(at + 1).includes('error'), 'and so does the next');
        assert.deepEqual(
          said.slice(at).filter((w) => w !== 'error'),
          [],
          'no read is said while reads fail',
        );
      } finally {
        fs.chmodSync(FEED, 0o644);
      }
      const back = said.length;
      await heard(() => said.slice(back).includes('read'), 'the first read that works is said, with nothing new written');
      assert.equal(count('line'), 1);
    } finally {
      watch.stop();
    }
  },
);

test("`wf --help` says which feed is whose: nemia watch, whose words are the client's, and ae watch", async () => {
  const outSpy = vi.spyOn(console, 'log');
  const out = () => outSpy.mock.calls.flatMap((args) => [args.join(' ')]);
  await main(['--help'], engineOf(testEngine().layer), undefined, undefined, ENV);
  const printed = out().join('\n');
  assert.equal(/^ {2}nemia feed\b/m.test(printed), false, 'nemia feed is retired: nemia watch --once reads once');
  assert.match(printed, /nemia watch follows what the workflow decides/);
  assert.match(printed, /ae watch/);
});

describe('feedWords says each run and step in the word nemia get runs prints, with its prune, its wait on a person and its slot', () => {
  test('feedWords says the run with its prune, what waits on a person as a note, and a slot wait without its count', () => {
    const steps = [{ name: 'plan', after: [], brief: 'plan it' }] as unknown as Parameters<typeof listing>[0]['steps'];
    const run = {
      id: 'r-1',
      brief: 'b',
      createdAt: '2026-09-22T10:00:00.000Z',
      steps: {},
      repo: '/r',
      branch: 'wf/r-1',
      base: 'main',
    } as unknown as Run;
    const held = listing(
      listingInput({
        steps,
        run,
        phaseOf: () => 'unknown',
        closeoutOf: () => undefined,
        asks: [],
        roundAsks: [],
        answers: [],
        waits: [],
        slot: { inFlight: 2, cap: 2 },
      }),
    );
    const a = feedWords(held, run, { status: 'running' });
    assert.deepEqual(a.run, { word: 'running', reason: 'Running' });
    assert.deepEqual(
      a.steps.map((s) => [s.word, s.reason, s.on]),
      [['waiting for a run slot', 'Waiting', 'limit']],
    );
    const other = listing(
      listingInput({
        steps,
        run,
        phaseOf: () => 'unknown',
        closeoutOf: () => undefined,
        asks: [],
        roundAsks: [],
        answers: [],
        waits: [],
        slot: { inFlight: 3, cap: 3 },
      }),
    );
    assert.deepEqual(feedWords(other, run, { status: 'running' }), a, 'the count in flight moving is not a change');
    assert.deepEqual(feedWords(held, { pruned: { at: '', worktrees: [] } }, { status: 'succeeded' }).run, {
      word: 'succeeded (pruned)',
      reason: 'Succeeded',
    });
    assert.deepEqual(
      feedWords(held, run, { status: 'awaiting approval' }).run,
      { word: 'awaiting approval', reason: 'AwaitingApproval' },
      "a run stopped on a person's word, and not on anything that broke, says what it stopped on",
    );
    assert.deepEqual(
      feedWords(held, { pruned: { at: '', worktrees: [] } }, { status: 'waiting' }).run,
      { word: 'waiting (pruned)', reason: 'AwaitingAnswer' },
      'pruned too',
    );
    assert.deepEqual(
      feedWords(held, run, { status: 'failed' }).run,
      { word: 'failed', reason: 'Failed' },
      'and one that broke says failed',
    );
  });
  describe("each step's reason and the run's are the ones the feed's word names, read off the same word", () => {
    const at = { id: 'r-1', brief: 'b', createdAt: '2026-09-22T10:00:00.000Z', repo: '/r', branch: 'wf/r-1', base: 'main' };
    const plan = [{ name: 'plan', after: [], brief: 'plan it' }] as unknown as ListedInput['steps'];
    const filed = { ...at, steps: { plan: { taskId: 't1' } } } as unknown as Run;
    const unfiled = { ...at, steps: {} } as unknown as Run;
    const done = { outcome: 'done' } as unknown as NonNullable<ReturnType<ListedInput['closeoutOf']>>;
    const rows: Array<[string, ListedInput, string]> = [
      [
        'a root the cap holds',
        { steps: plan, run: unfiled, phaseOf: () => 'unknown', closeoutOf: () => undefined, slot: { inFlight: 2, cap: 2 } },
        'Waiting/limit',
      ],
      [
        'a root waiting on a run',
        {
          steps: plan,
          run: { ...unfiled, after: ['r-0'] },
          phaseOf: () => 'unknown',
          closeoutOf: () => undefined,
          waits: [{ run: 'r-0' }],
        },
        'Waiting/run',
      ],
      ['a task filed and not started', { steps: plan, run: filed, phaseOf: () => 'pending', closeoutOf: () => undefined }, 'Pending'],
      ['a session at work, in a live word', { steps: plan, run: filed, phaseOf: () => 'working', closeoutOf: () => undefined }, 'Running'],
      ['a session ending', { steps: plan, run: filed, phaseOf: () => 'ending', closeoutOf: () => undefined }, 'Running'],
      [
        'a session its harness blocked, with what it waits for',
        { steps: plan, run: filed, phaseOf: () => 'needs-human', closeoutOf: () => undefined, waitingOf: () => 'permission prompt' },
        'AwaitingAnswer/session',
      ],
      [
        'a step that signed off blocked',
        { steps: plan, run: filed, phaseOf: () => 'succeeded', closeoutOf: () => ({ outcome: 'blocked', needs: 'x' }) as never },
        'AwaitingAnswer/closeout',
      ],
      [
        'a step waiting on the steps before it',
        {
          steps: [...plan, { name: 'build', after: ['plan'], brief: 'build it' }] as unknown as ListedInput['steps'],
          run: unfiled,
          phaseOf: () => 'unknown',
          closeoutOf: () => undefined,
        },
        'Pending',
      ],
      [
        'a word the feed names no reason of, signed done',
        { steps: plan, run: filed, phaseOf: () => 'idle', closeoutOf: () => done },
        'Succeeded',
      ],
      [
        'a word the feed names no reason of, its closeout unreadable',
        { steps: plan, run: filed, phaseOf: () => 'restarting', closeoutOf: () => ({ error: 'no' }) },
        'UnreadableCloseout',
      ],
      [
        'a word the feed names no reason of, nothing said',
        { steps: plan, run: filed, phaseOf: () => 'idle', closeoutOf: () => undefined },
        'Unknown',
      ],
      [
        'a task the engine has no record of, signed done',
        { steps: plan, run: filed, phaseOf: () => 'unknown', closeoutOf: () => done },
        'Failed',
      ],
    ];
    for (const [why, input, reason] of rows)
      test(why, () =>
        assert.deepEqual(
          coded(input)
            .steps.map((s) => [s.reason, s.on ?? s.via].filter(Boolean).join('/'))
            .slice(-1),
          [reason],
          'the row says the reason its word names',
        ),
      );
    test("the run's reason is the one its word and note name, a held run's `Waiting` on run", () => {
      const l = listing(listingInput({ steps: plan, run: filed, phaseOf: () => 'running', closeoutOf: () => undefined }));
      const hold = { at: '2026-09-22T10:00:00.000Z', until: ['r-0'] };
      const cases: Array<[Pick<Run, 'pruned' | 'hold'>, Parameters<typeof feedWords>[2]['status'], string]> = [
        [{}, 'running', 'Running'],
        [{ hold }, 'running', 'Waiting'],
        [{ hold }, 'cancelled', 'Cancelled'],
        [{ hold }, 'awaiting approval', 'AwaitingApproval'],
        [{ pruned: { at: '', worktrees: [] } }, 'succeeded', 'Succeeded'],
        [{}, 'waiting', 'AwaitingAnswer'],
        [{}, 'failed', 'Failed'],
      ];
      for (const [run, status, reason] of cases) {
        const said = feedWords(l, run, { status }).run;
        assert.deepEqual([said.reason, reasonOf(said, 'Run')], [reason, reason], `${status}${run.hold ? ', held' : ''}`);
      }
      const on = (until: string[]) => feedWords(l, { hold: { ...hold, until } }, { status: 'running' }).run.on;
      assert.deepEqual([on(['r-0']), on([])], ['run', 'hold'], 'a hold that names a run waits on it, one that names none on the hold');
    });
  });
  test("a run a person's word stops says its first waiting step's reason, and a held run waits on the runs its hold names, or on the hold where it names none", () => {
    const step = (reason: 'OverBudget' | 'AwaitingApproval' | 'Running' | 'Unsigned') => codedStep({ reason }) satisfies CodedStep;
    assert.deepEqual(runCodes('running', ['r-2']), { reason: 'Waiting', on: 'run', phase: 'pending' });
    assert.deepEqual(runCodes('running', []), { reason: 'Waiting', on: 'hold', phase: 'pending' }, 'a hold that names no run');
    assert.deepEqual(runCodes('waiting', null, [step('Running'), step('OverBudget'), step('AwaitingApproval')]), {
      reason: 'OverBudget',
      phase: 'waiting',
    });
    assert.deepEqual(runCodes('waiting', null, [step('AwaitingApproval'), step('Unsigned')]), { reason: 'Unsigned', phase: 'waiting' });
    assert.deepEqual(runCodes('waiting', null, [codedStep({ reason: 'AwaitingAnswer', via: 'closeout' })]), {
      reason: 'AwaitingAnswer',
      via: 'closeout',
      phase: 'waiting',
    });
    assert.deepEqual(runCodes('awaiting approval', null, [step('AwaitingApproval')]).reason, 'AwaitingApproval');
  });
  test("the feed's word for a step waiting on a person is the word `nemia get runs` prints, with what its harness waits for", () => {
    const steps = [{ name: 'plan', after: [], brief: 'plan it' }] as unknown as Parameters<typeof listing>[0]['steps'];
    const run = {
      id: 'r-1',
      brief: 'b',
      createdAt: '2026-09-22T10:00:00.000Z',
      steps: { plan: { taskId: 't1' } },
      repo: '/r',
      branch: 'wf/r-1',
      base: 'main',
    } as unknown as Run;
    const blockedWith = (waitingOf: (id: string) => string | undefined) =>
      listing(
        listingInput({
          steps,
          run,
          phaseOf: (id) => (id === 't1' ? 'needs-human' : 'unknown'),
          closeoutOf: () => undefined,
          asks: [],
          roundAsks: [],
          answers: [],
          waits: [],
          waitingOf,
        }),
      );
    const waiting = blockedWith((id) => (id === 't1' ? 'permission prompt' : undefined));
    assert.equal(waiting.steps[0].message, 'needs-human', "the listing's word is the bare one");
    assert.equal(waiting.steps[0].waits, 'waiting for a permission prompt', 'and the wait is beside it');
    assert.equal(
      feedWords(waiting, run, { status: 'running' }).steps[0].word,
      'needs-human: waiting for a permission prompt',
      'the feed gives the word as `nemia get runs` prints it, the wait included',
    );
    assert.equal(
      feedWords(
        blockedWith(() => undefined),
        run,
        { status: 'running' },
      ).steps[0].word,
      'needs-human',
      'a step whose harness says nothing of its wait is the bare word',
    );
  });
});

describe('foldFeed keeps the last word of each run and step, forgets a removed run, and feedChanges owes a line only for what moved', () => {
  test('the fold keeps the last word of each run and step, forgets a removed run, and the diff owes a line only for what moved', () => {
    const at = '2026-09-22T10:00:00.000Z';
    const fold = foldFeed(freshFold(), [
      { at, run: 'r-1', word: 'running' },
      { at, run: 'r-1', step: 'plan', word: 'pending' },
      { at, run: 'r-1', step: 'plan', word: 'running' },
      { at, run: 'r-2', word: 'running' },
      { at, run: 'r-2', word: 'removed' },
      { at, run: 'r-3', word: 'running', note: 'waiting on you: approve plan' },
    ]);
    assert.deepEqual([...fold.said.keys()], ['Run/r-1', 'Step/r-1/plan', 'Run/r-3']);
    const now = new Map([
      [
        'r-1',
        {
          run: { word: 'running' },
          steps: [
            { name: 'plan', word: 'running' },
            { name: 'implement', word: 'waiting' },
          ],
        },
      ],
      ['r-3', { run: { word: 'running' }, steps: [] }],
      ['r-2', { run: { word: 'running' }, steps: [] }],
    ]);
    assert.deepEqual(
      feedChanges(fold, now, at),
      [
        { at, run: 'r-1', step: 'implement', word: 'waiting' },
        { at, run: 'r-3', word: 'running' },
        { at, run: 'r-2', word: 'running' },
      ].map(upgraded),
      'a new step, a note gone, and a run back under an id it had',
    );
    assert.deepEqual(
      feedChanges(fold, new Map(), at),
      [
        { at, run: 'r-1', word: 'removed' },
        { at, run: 'r-3', word: 'removed' },
      ].map(upgraded),
    );
  });
  test("a removed run's one-shots go with it: a run back under an id it had says its acts again, and never reads them as already written", () => {
    const at = '2026-09-22T10:00:00.000Z';
    const put = '2026-09-22T09:00:00.000Z';
    const oneShotsOf = (run: string) =>
      [
        { at, run, word: 'cancel asked', note: `at ${put}` },
        { at, run, word: 'hold put', note: `since ${put}` },
        { at, run, step: 'plan', word: 'approved', note: `try 1 · at ${put}`, try: 1 },
        { at, run, step: 'plan', word: 'denied: Bash(git push)', note: 'try 1', call: 'Bash(git push)', try: 1 },
      ] satisfies FeedLine[];
    const fold = foldFeed(freshFold(), [...oneShotsOf('r-1'), ...oneShotsOf('r-1x'), { at, run: 'r-1', word: 'running' }]);
    assert.equal([...fold.shots.keys()].length, 8, 'the fixture holds four one-shots of each run, of its own kind and of its step');

    foldFeed(fold, [{ at, run: 'r-1', word: 'removed' }]);
    assert.deepEqual(
      [...fold.shots.keys()].map((key) => key.slice(key.indexOf(' ') + 1).split('#')[0]).sort(),
      ['Run/r-1x', 'Run/r-1x', 'Step/r-1x/plan', 'Step/r-1x/plan'],
      "a removal takes the run's one-shots with it, its own and its steps' — and leaves every other run's, an id this one is a prefix of included",
    );
    assert.deepEqual([...fold.said.keys()], [], 'as it takes its words');

    const words: FeedWords = {
      run: { word: 'running' },
      steps: [{ name: 'plan', word: 'running' }],
      acts: [
        { word: 'cancel asked', note: `at ${put}` },
        { step: 'plan', word: 'approved', note: `try 1 · at ${put}`, try: 1 },
      ],
      held: put,
    };
    assert.deepEqual(
      feedChanges(fold, new Map([['r-1', words]]), at)
        .filter((l) => l.reason !== 'Running')
        .map((l) => [l.reason, l.note]),
      [
        ['CancelAsked', `at ${put}`],
        ['Approved', `try 1 · at ${put}`],
        ['HoldPut', `since ${put}`],
      ],
      'a run back under an old id says each of its acts again',
    );
  });
  test('a feed written before the signature and one written after fold to the same state, and a removal of either shape forgets the run', () => {
    const at = '2026-10-16T04:00:00.000Z';
    const v0: FeedLine[] = [
      { at, run: 'r-1', word: 'running' },
      { at, run: 'r-1', step: 'plan', word: 'pending' },
      { at, run: 'r-1', step: 'plan', word: 'running', note: 'waiting on you: approve the plan' },
      { at, run: 'r-2', word: 'succeeded' },
      { at, run: 'r-2', step: 'plan', word: 'unverified · done' },
    ];
    const v1: FeedLine[] = [
      {
        at,
        run: 'r-1',
        word: 'running',
        apiVersion: FEED_VERSION,
        involved: { kind: 'Run', name: 'r-1' },
        labels: { run: 'r-1', factory: 'nemia', workflow: 'build' },
        reason: 'Running',
        type: 'Normal',
        source: 'tick',
        message: 'running',
      },
      {
        at,
        run: 'r-1',
        step: 'plan',
        word: 'pending',
        apiVersion: FEED_VERSION,
        involved: { kind: 'Step', name: 'r-1/plan' },
        labels: { run: 'r-1', factory: 'nemia', workflow: 'build', step: 'plan', agent: 'ada' },
        reason: 'Pending',
        type: 'Normal',
        source: 'tick',
        message: 'pending',
      },
      {
        at,
        run: 'r-1',
        step: 'plan',
        word: 'running',
        note: 'waiting on you: approve the plan',
        apiVersion: FEED_VERSION,
        involved: { kind: 'Step', name: 'r-1/plan' },
        labels: { run: 'r-1', factory: 'nemia', workflow: 'build', step: 'plan', agent: 'ada' },
        reason: 'Running',
        type: 'Normal',
        waits: 'person',
        source: 'tick',
        message: 'running · waiting on you: approve the plan',
      },
      {
        at,
        run: 'r-2',
        word: 'succeeded',
        apiVersion: FEED_VERSION,
        involved: { kind: 'Run', name: 'r-2' },
        labels: { run: 'r-2', factory: 'nemia', workflow: 'build' },
        reason: 'Succeeded',
        type: 'Normal',
        source: 'tick',
        message: 'succeeded',
      },
      {
        at,
        run: 'r-2',
        step: 'plan',
        word: 'unverified · done',
        apiVersion: FEED_VERSION,
        involved: { kind: 'Step', name: 'r-2/plan' },
        labels: { run: 'r-2', factory: 'nemia', workflow: 'build', step: 'plan', agent: 'ada' },
        reason: 'Succeeded',
        type: 'Normal',
        source: 'tick',
        message: 'unverified · done',
      },
    ];

    assert.deepEqual(
      [...foldFeed(freshFold(), v0).said.keys()],
      ['Run/r-1', 'Step/r-1/plan', 'Run/r-2', 'Step/r-2/plan'],
      'a line of a step keys on the step, never on the run it belongs to',
    );
    assert.deepEqual(
      foldFeed(freshFold(), v0),
      foldFeed(freshFold(), v1),
      'the same events in the two shapes fold to the same state: what each is about is derived the one way',
    );

    const fromSigned = foldFeed(freshFold(), v1);
    foldFeed(fromSigned, [{ at, run: 'r-1', word: REMOVED }]);
    assert.deepEqual(
      [...fromSigned.said.keys()],
      ['Run/r-2', 'Step/r-2/plan'],
      'a removal written before the signature forgets a run folded from signed lines, and its steps with it',
    );

    const fromUnsigned = foldFeed(freshFold(), v0);
    foldFeed(fromUnsigned, [
      {
        at,
        run: 'r-2',
        word: REMOVED,
        apiVersion: FEED_VERSION,
        involved: { kind: 'Run', name: 'r-2' },
        labels: { run: 'r-2', factory: 'nemia', workflow: 'build' },
        reason: 'Removed',
        type: 'Normal',
        source: 'person',
        message: 'removed',
      },
    ]);
    assert.deepEqual(
      [...fromUnsigned.said.keys()],
      ['Run/r-1', 'Step/r-1/plan'],
      'and a signed removal forgets a run folded from lines written before the signature',
    );
  });
  test("a store line is a one-shot of the store's, never a run's word, and a run removed leaves it", () => {
    const at = '2026-10-16T03:45:00.000Z';
    const paused: FeedLine = { at, store: 'store', word: 'store paused', note: `since ${at}` };
    assert.equal(isRunLine(paused), false);
    assert.equal(isStoreLine(paused), true);
    assert.deepEqual(
      upgraded(paused).involved,
      { kind: 'Store', name: 'store' },
      'a line written before it was signed is the store all the same',
    );
    const fold = foldFeed(freshFold(), [paused, { at, run: 'r-1', word: 'running' }, { at, run: 'r-1', word: REMOVED }]);
    assert.deepEqual([...fold.said.keys()], [], 'no word of the store is kept, and the run is forgotten');
    assert.deepEqual([...fold.shots.entries()], [[`StorePaused Store/store#0#since ${at}`, 1]], 'and the put is counted still');
    assert.deepEqual(feedChanges(fold, new Map(), at, new Set(), { at }), [], 'so the put standing is owed again by nobody');
  });
  test('REFUSED: a run at rest whose words stand owes no line for a note reworded — a word moved, a step new to the fold and a run gone still do', () => {
    const at = '2026-10-05T19:29:00.000Z';
    const fold = foldFeed(freshFold(), [
      { at, run: 'r-1', word: 'succeeded' },
      { at, run: 'r-1', step: 'plan', word: 'done' },
      { at, run: 'r-2', word: 'succeeded' },
    ]);
    const reworded = {
      run: { word: 'succeeded', note: 'a note it never had' },
      steps: [{ name: 'plan', word: 'done', note: 'said to 2 times' }],
    };
    assert.deepEqual(
      feedChanges(fold, new Map([['r-1', { ...reworded, atRest: true as const }]]), at, new Set(['r-2'])),
      [],
      'at rest, the same words with new notes are a change of wording, not of the run',
    );
    assert.deepEqual(
      feedChanges(fold, new Map([['r-1', reworded]]), at, new Set(['r-2'])),
      [
        { at, run: 'r-1', word: 'succeeded', note: 'a note it never had' },
        { at, run: 'r-1', step: 'plan', word: 'done', note: 'said to 2 times' },
      ].map(upgraded),
      'in flight, a note that moved is a line',
    );
    const moved = { ...reworded, atRest: true as const, steps: [{ name: 'plan', word: 'failed', note: 'said to 2 times' }] };
    assert.deepEqual(
      feedChanges(fold, new Map([['r-1', moved]]), at, new Set(['r-2'])),
      [upgraded({ at, run: 'r-1', step: 'plan', word: 'failed', note: 'said to 2 times' })],
      'at rest, a word that moved is a line, with its note',
    );
    const added = { ...reworded, atRest: true as const, steps: [...reworded.steps, { name: 'ship', word: 'done' }] };
    assert.deepEqual(
      feedChanges(fold, new Map([['r-1', added]]), at, new Set(['r-2'])),
      [upgraded({ at, run: 'r-1', step: 'ship', word: 'done' })],
      'at rest, a step the feed never named says its word',
    );
    assert.deepEqual(
      feedChanges(fold, new Map([['r-1', { ...reworded, atRest: true as const }]]), at),
      [upgraded({ at, run: 'r-2', word: 'removed' })],
      'a run gone from the store is removed, at rest or not',
    );
  });
});

describe('publishedOf gives each line written the bytes it was written at, and none where another writer appended among them', () => {
  test('each line written is published with the bytes it was written at: after the newline that ended a torn line, in bytes not characters', () => {
    const at = '2026-09-22T10:00:00.000Z';
    const lines: FeedLine[] = [
      { at, run: 'r-1', word: 'running' },
      { at, run: 'r-1', step: 'plan', word: 'waiting', note: 'on you — approve' },
    ];
    const sizes = lines.map((l) => Buffer.byteLength(`${JSON.stringify(l)}\n`));
    assert.notEqual(sizes[1], `${JSON.stringify(lines[1])}\n`.length, 'the second line holds a character of more than one byte');
    const written = sizes[0] + sizes[1];
    assert.deepEqual(publishedOf({ lines, before: 100, after: 100 + written, leading: '' }), [
      { from: 100, to: 100 + sizes[0], line: lines[0] },
      { from: 100 + sizes[0], to: 100 + written, line: lines[1] },
    ]);
    assert.deepEqual(
      publishedOf({ lines, before: 100, after: 101 + written, leading: '\n' }).map(({ from, to }) => [from, to]),
      [
        [101, 101 + sizes[0]],
        [101 + sizes[0], 101 + written],
      ],
      'a newline written first to end a line a writer died in the middle of is no line of its own',
    );
  });
  test('REFUSED: lines another writer appended among are published with no bytes — the file is grown by more than they are, so its readers read it', () => {
    const lines: FeedLine[] = [{ at: '2026-09-22T10:00:00.000Z', run: 'r-1', word: 'running' }];
    const size = Buffer.byteLength(`${JSON.stringify(lines[0])}\n`);
    assert.equal(publishedOf({ lines, before: 0, after: size, leading: '' }).length, 1);
    assert.deepEqual(publishedOf({ lines, before: 0, after: size + 40, leading: '' }), []);
    assert.deepEqual(publishedOf({ lines: [], before: 7, after: 7, leading: '' }), []);
  });
});
