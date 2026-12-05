/**
 * Nemia's machine, pure — what the keeper owes on a beat is the laws of `contracts/nemia-keep.contract.ts`, proved on `nemiaDue` and
 * `quietOf` by the verifier — her custom words judged changed and the
 * words said to her, a word that is no level, her task's id, her machine (the state read from the facts, no act the keeper owes refused,
 * the reader agreeing with each move) and her diagram printed from it, her selectors waking her alone on
 * a denied call, and her settings turning the daemon's start off. The keeper acting on the table, on the engine's stand-in, is told in
 * `test/nemia-keeper.test.ts`.
 */
import { afterAll, describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { DEFAULT_SELECTORS } from '../subscription/index.ts';
import { parseSelectors, selects } from '../watch/selector.ts';
import { DEMAND_OFF } from '../demand/demand.ts';
import { DENIED, LINE_WORDS, upgraded } from '../feed/index.ts';
import { names } from '../../test/assessed.ts';
import type { Keeping } from '../../contracts/nemia-keep.contract.ts';
import {
  NEMIA_SEEN,
  NEMIA_SELECTORS,
  customChanged,
  levelRefusal,
  nemiaDiagram,
  nemiaDue,
  nemiaGraph,
  nemiaMove,
  nemiaStateOf,
  nemiaSettings,
  nemiaTaskId,
  outdatedOf,
  toldCustom,
  folderUnmade,
  trustRefused,
  type HerSubscription,
  type HerTask,
  type NemiaAct,
  type NemiaState,
  type Seen,
} from './nemia.ts';

describe('`customChanged` and `toldCustom`: her custom words changed are those she was not last filed or told with, and are told whole', () => {
  const FILED = 'Her shipped instruction.\n\nAnswer in French.\n';
  test('her shipped instruction is never compared: the same words under another instruction are no change', () => {
    assert.equal(customChanged({ words: 'Answer in French.' }, 'Answer in French.', 'Another instruction.\n'), false);
    assert.equal(customChanged({}, undefined, 'Another instruction.\n\nOnce a paragraph of hers.\n'), false);
  });
  test('a record of what she was told: other words, words removed and words added are each a change', () => {
    assert.equal(customChanged({ words: 'Answer in French.' }, 'Answer in Dutch.', FILED), true);
    assert.equal(customChanged({ words: 'Answer in French.' }, undefined, FILED), true, 'removed: told');
    assert.equal(customChanged({}, 'Answer in French.', FILED), true, 'added: told');
  });
  test('no record: judged by the words her instruction ends with, and never a removal', () => {
    assert.equal(customChanged(undefined, 'Answer in French.', FILED), false, 'no record: her instruction ends with them');
    assert.equal(customChanged(undefined, 'Answer in Dutch.', FILED), true, 'no record: it ends with others');
    assert.equal(customChanged(undefined, 'Answer in Dutch.', undefined), true, 'no record and no instruction');
    assert.equal(customChanged(undefined, undefined, FILED), false, 'no record: whether she had words is unknown, so no removal');
  });
  test("the words that tell her carry the person's new words whole, or say she has none", () => {
    const told = toldCustom('Answer in French.\nTimes in Montreal.');
    assert.ok(told.includes('Answer in French.\nTimes in Montreal.'), told);
    assert.match(told, /replac/);
    const cleared = toldCustom(undefined);
    assert.match(cleared, /removed/);
    assert.match(cleared, /none/);
  });
});

describe('`levelRefusal`: manual, semi-auto and auto are levels; a word that is none is refused, naming the command', () => {
  for (const level of ['manual', 'semi-auto', 'auto'])
    test(`${level} is a level`, () => {
      assert.equal(levelRefusal(level), undefined);
    });
  test('REFUSED: "on" is no level', () => {
    names(levelRefusal('on'), '"on"', 'nemia level [manual|semi-auto|auto]', '--factory <name>', '--for <duration>', '--end');
  });
});

test("her task's id is nemia- and the digits of the moment the keeper files her", () => {
  assert.equal(nemiaTaskId('2026-10-05T16:27:03.120Z'), 'nemia-20261005162703120');
});

describe('her machine: the state read from the facts, and what each act of the keeper does to it', () => {
  const KEPT = { task: 't', scoped: true, selected: true };
  const OPENED: HerTask = { settled: false, stopRequested: false };
  const TASKS: (HerTask | undefined)[] = [
    undefined,
    OPENED,
    { settled: true, stopRequested: false },
    { settled: false, stopRequested: true },
  ];
  const SUBSCRIPTIONS: (HerSubscription | undefined)[] = [undefined, KEPT, { ...KEPT, task: 'other' }];
  const BOOLS = [false, true];

  test('every example reads as its own state', () => {
    for (const [state, seen] of Object.entries(NEMIA_SEEN)) assert.equal(nemiaStateOf(seen.facts, seen.task, seen.subscribed), state);
  });

  test('no act the keeper owes is refused by her machine, whatever the facts', () => {
    let beats = 0;
    for (const above of BOOLS)
      for (const rested of BOOLS)
        for (const stoppedMarked of BOOLS)
          for (const heard of BOOLS)
            for (const owed of BOOLS)
              for (const answered of BOOLS)
                for (const quiet of BOOLS)
                  for (const asking of BOOLS)
                    for (const trusted of [undefined, true, false])
                      for (const task of TASKS)
                        for (const subscribed of SUBSCRIPTIONS) {
                          const keeping: Keeping = {
                            above,
                            task: 't',
                            ...(trusted === undefined ? {} : { trusted }),
                            rested,
                            stoppedMarked,
                            heard,
                            idle: quiet,
                            idleMarked: false,
                            quiet,
                            stale: true,
                            up: true,
                            asking,
                            closing: asking,
                            owed,
                            answered,
                          };
                          let state = nemiaStateOf(keeping, task, subscribed);
                          for (const act of nemiaDue(keeping, task, subscribed)) {
                            const move = nemiaMove(state, act, above);
                            assert.notEqual(move.kind, 'refused', `${act} from ${state}: ${JSON.stringify({ keeping, task, subscribed })}`);
                            if (move.kind === 'edge') state = move.to;
                          }
                          beats++;
                        }
    assert.equal(beats, 2 ** 8 * 3 * TASKS.length * SUBSCRIPTIONS.length);
  });

  test('the reader agrees with each move: the facts after an act read as the state the move lands on', () => {
    const after = (act: NemiaAct, seen: Seen) => {
      const { facts, task, subscribed } = seen;
      const kept = task === undefined ? {} : { task };
      let next: Seen = seen;
      if (act === 'file') next = { facts: { ...facts, rested: false, heard: false }, task: OPENED, subscribed };
      if (act === 'subscribe') next = { facts, ...kept, subscribed: { ...KEPT, task: facts.task ?? 't' } };
      if (act === 'drop') next = { facts, ...kept };
      if (act === 'rest') next = { facts: { ...facts, rested: true }, task: { settled: false, stopRequested: true }, subscribed };
      if (act === 'trust') next = { facts: { ...facts, trusted: true }, ...kept, subscribed };
      return next;
    };
    const acts: NemiaAct[] = [
      'trust',
      'file',
      'subscribe',
      'drop',
      'rest',
      'markStopped',
      'markIdle',
      'sayCustom',
      'sayOutbox',
      'record',
      'answer',
    ];
    let moved = 0;
    for (const [from, seen] of Object.entries(NEMIA_SEEN) as [NemiaState, Seen][])
      for (const act of acts) {
        const move = nemiaMove(from, act, seen.facts.above);
        if (move.kind === 'refused') continue;
        const next = after(act, seen);
        assert.equal(nemiaStateOf(next.facts, next.task, next.subscribed), move.kind === 'edge' ? move.to : from, `${act} from ${from}`);
        moved++;
      }
    assert.ok(moved > 0);
  });

  test('her diagram draws each move that is not refused and each outside event that changes where she is', () => {
    const drawn = nemiaDiagram().split('\n');
    assert.equal(drawn[0], 'stateDiagram-v2');
    for (const line of [
      '  talking --> leaving: rest',
      '  due --> filed: file [above manual]',
      '  due --> talking: file [at manual]',
      '  untrusted --> due: trust',
      '  stopped --> due: message (by person)',
      '  stopped --> resting: lowered (by person)',
      '  kept --> stopped: ended (by engine)',
    ])
      assert.ok(drawn.includes(line), line);
    assert.ok(
      drawn.every((line) => !line.startsWith('  stopped -->') || line.startsWith('  stopped --> stopped:') || line.includes('(by ')),
      'no act of the keeper leaves stopped',
    );
    const graph = nemiaGraph();
    assert.equal(drawn.length, 2 + graph.moves.length + graph.outside.length);
  });
});

test("a factory's level changed wakes her, and only her — her selectors name reason=LevelChanged, which the default does not", () => {
  const level = upgraded({
    at: '2026-11-05T13:00:00.000Z',
    store: 'store',
    word: LINE_WORDS.LevelChanged,
    note: 'acme is at auto',
    involved: { kind: 'Store', name: 'store' },
    labels: { factory: 'acme' },
  });
  assert.deepEqual([level.reason, level.source, level.waits], ['LevelChanged', 'person', undefined], "a person's deed, waiting on nobody");
  assert.equal(selects(parseSelectors([...NEMIA_SELECTORS]), level), true, 'she is told of a raise as of a gate');
  assert.equal(selects(parseSelectors([...DEFAULT_SELECTORS]), level), false, 'and nobody else is woken');
});

test("a factory's conflicts pending wake her, and only her — her selectors name reason=ConflictsPending, which the default does not", () => {
  const pending = upgraded({
    at: '2026-11-11T13:00:00.000Z',
    factory: 'acme',
    word: LINE_WORDS.ConflictsPending,
    note: 'RULES.md:1-1: choose one',
    involved: { kind: 'Factory', name: 'acme' },
    labels: { factory: 'acme' },
  });
  assert.deepEqual(
    [pending.reason, pending.type, pending.waits],
    ['ConflictsPending', 'Normal', undefined],
    'a wait on a person by her selector, not by waits',
  );
  assert.equal(selects(parseSelectors([...NEMIA_SELECTORS]), pending), true, 'she is told of an upgrade waiting on a choice');
  assert.equal(selects(parseSelectors([...DEFAULT_SELECTORS]), pending), false, 'and nobody else is woken');
  const settled = upgraded({
    at: '2026-11-11T14:00:00.000Z',
    factory: 'acme',
    word: LINE_WORDS.ConflictsSettled,
    involved: { kind: 'Factory', name: 'acme' },
    labels: { factory: 'acme' },
  });
  assert.equal(selects(parseSelectors([...NEMIA_SELECTORS]), settled), false, 'their settling is routine news, in her digest');
});

test("REFUSED: a step's denied call wakes her, and only her — her selectors name reason=ToolDenied, which the default does not", () => {
  const shot = upgraded({
    at: '2026-10-05T16:00:00.000Z',
    run: 'r-1',
    step: 'build',
    word: 'denied: Bash(git push)',
    note: 'try 2',
    involved: { kind: 'Step', name: 'r-1/build' },
    labels: { run: 'r-1', factory: 'nemia', workflow: 'build', step: 'build', agent: 'ada' },
    call: 'Bash(git push)',
    try: 2,
  });
  assert.equal(shot.reason, 'ToolDenied', 'a denial is a signal of its own');
  assert.equal(selects(parseSelectors([...NEMIA_SELECTORS]), shot), true, 'she is told of every denial at once');
  assert.equal(selects(parseSelectors([...DEFAULT_SELECTORS]), shot), false, 'and nobody else is woken, as nobody is today');
  assert.ok(shot.word.startsWith(DENIED), `the one-shot's word leads with ${JSON.stringify(DENIED)}, and her selector reads its reason`);
  assert.deepEqual(
    [...NEMIA_SELECTORS],
    ['waits=person', 'reason=ToolDenied', 'reason=LevelChanged', 'reason=ConflictsPending'],
    'four lines a person reads in her record',
  );
  assert.equal(shot.waits, undefined, 'a denial waits on nobody: the step runs on');
});

test('a nemia she types starts no daemon beside the one that keeps her, with a bin of its own or none', () => {
  const rules = { ask: ['Bash(nemia cancel:*)'], deny: [] };
  assert.deepEqual(JSON.parse(nemiaSettings(rules, undefined, '/usr/bin')).env, { [DEMAND_OFF]: 'off' });
  assert.deepEqual(JSON.parse(nemiaSettings(rules, '/srv/nemia/bin', '/usr/bin:/srv/nemia/bin')).env, {
    [DEMAND_OFF]: 'off',
    PATH: '/srv/nemia/bin:/usr/bin',
  });
});

describe("`trustRefused` and `folderUnmade`: each refusal of her folder's trust names what to mend, and offers no command to run the harness by hand", () => {
  const not = { harness: 'Claude Code', folder: '/store/nemia', file: '/home/me/.claude.json', never: null, refused: null };
  const hand = 'run Claude Code in /store/nemia once and accept its prompt';
  const rows: [string, string][] = [
    [
      'a file that did not read',
      trustRefused({ ...not, refused: `/home/me/.claude.json was left as it is, since it is not JSON: ${hand}` }),
    ],
    [
      'a file whose projects entry is no object',
      trustRefused({ ...not, refused: `/home/me/.claude.json was left as it is, since its \`projects\` is no object: ${hand}` }),
    ],
    [
      'a file that changed under every write',
      trustRefused({
        ...not,
        refused: `/home/me/.claude.json changed under each of 5 writes and was left as it is: ask again, or ${hand}`,
      }),
    ],
    ['a file that did not take the trust, the runtime saying nothing', trustRefused(not)],
    ['a write that threw', trustRefused(not, 'EACCES: permission denied')],
    ['a folder the harness never keeps a trust of', trustRefused({ ...not, never: 'Claude Code keeps no trust of a home directory' })],
    ['her folder that could not be made', folderUnmade('/store/nemia', 'EACCES: permission denied, mkdir')],
  ];
  for (const [row, words] of rows)
    test(row, () => {
      assert.ok(words.includes('/store/nemia'), 'her folder named');
      assert.doesNotMatch(words, /&&|\bcd |mkdir -p|accept its prompt|in a terminal/, 'no command to run by hand');
    });
  afterAll(() => {
    assert.ok(rows[0]?.[1].includes('it is not JSON'), "the runtime's reason carried");
    assert.ok(rows[1]?.[1].includes('`projects` is no object'), 'a file that parses but whose entry is no object says so');
    assert.ok(rows[2]?.[1].includes('changed under each of 5 writes'), 'a file that changed under every write says so');
    assert.ok(
      rows.slice(0, 5).every(([, words]) => words.includes(not.file)),
      "the harness's file named where it is what to mend",
    );
    assert.ok(rows[4]?.[1].includes('EACCES'), 'what the write threw said');
    assert.ok(rows[5]?.[1].includes('WF_ROOT'), 'the store moved, where her folder is the home directory');
    assert.ok(!rows[6]?.[1].includes(not.file), "her folder unmade sends no one to the harness's file");
  });
});

describe('`outdatedOf`: her open session runs an older definition where its record holds none or another than the one built in', () => {
  const BUILTIN = '0123456789abcdef';
  test('no record, or a record with no task, is not outdated', () => {
    assert.equal(outdatedOf(undefined, BUILTIN), false);
    assert.equal(outdatedOf({ tasks: [] }, BUILTIN), false);
  });
  test('a task put to rest or seen ended is not outdated: its next filing takes the built-in definition', () => {
    assert.equal(outdatedOf({ tasks: ['nemia-1'], definition: 'other', rested: '2026-12-05T00:00:00.000Z' }, BUILTIN), false);
    assert.equal(outdatedOf({ tasks: ['nemia-1'], definition: 'other', stoppedSeen: '2026-12-05T00:00:00.000Z' }, BUILTIN), false);
  });
  test('a definition absent or other than the built-in one is outdated, an equal one is not', () => {
    assert.equal(outdatedOf({ tasks: ['nemia-1'] }, BUILTIN), true);
    assert.equal(outdatedOf({ tasks: ['nemia-1'], definition: 'other' }, BUILTIN), true);
    assert.equal(outdatedOf({ tasks: ['nemia-1'], definition: BUILTIN }, BUILTIN), false);
  });
});
