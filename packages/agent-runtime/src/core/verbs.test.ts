/**
 * A person's verbs, as the lifecycle declares them (`VERBS`), against what their refusals and the journal do. Over every journal shape
 * of the lifecycle's corpus and a few of this file's own, `verbBreaches` holds each verb to its data: its refusal lets it journal only
 * in the states it is taken from, and in each of them at least once; the entry it journals makes the next pass read the state the data
 * names; and it has a writer whose entry is the kind the data names. Each refusal is the lifecycle's move (`verbMove`). Planted
 * fixtures make it refuse.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { fold, lifecycleOf, type Event, type State } from './domain.ts';
import { verbMove } from './verbs.ts';
import { STATES, VERBS, type LifecycleState, type Verb } from './lifecycle.ts';
import { answerRefusalOf, closeRefusalOf, stopRefusalOf } from './engine/filing.ts';
import { at, ended, filed, JOURNALS, S, signed, spawned, starting, TASK } from '../../test/lifecycle-corpus.ts';

/** How a verb is written: its refusal, off the record, and the entry it journals when it is not refused. */
type Writer = { refusal: (taskId: string, state: State | undefined) => { readonly message: string } | undefined; entry: Event };

const WRITES: Record<string, Writer> = {
  requestStop: { refusal: stopRefusalOf, entry: { kind: 'stop-requested', at: at(9 * S) } },
  answer: { refusal: (id, state) => answerRefusalOf(id, state, 'go on'), entry: { kind: 'input', at: at(9 * S), text: 'go on' } },
  close: { refusal: closeRefusalOf, entry: { kind: 'closed', at: at(9 * S) } },
};

/**
 * The corpus's journals, and the ones it lacks: a task settled each other way, and a held one signed without a session or asked
 * to stop.
 */
const OWN: Record<string, Event[]> = {
  'settled failed': [filed(), starting(1), spawned(1), ended(1, 'failed'), { kind: 'settled', at: at(3 * S), outcome: 'failed' }],
  'settled stopped': [filed(), { kind: 'stop-requested', at: at(0) }, { kind: 'settled', at: at(S), outcome: 'stopped' }],
  'held open, signed, no session recorded': [filed({ holdOpen: true }), starting(1), spawned(1), ended(1, 'succeeded')],
  'held open, signed, stop asked': [
    filed({ holdOpen: true }),
    starting(1),
    spawned(1),
    signed(1),
    { kind: 'stop-requested', at: at(3 * S) },
  ],
};
const ALL = { ...JOURNALS, ...OWN };

const inOrder = (states: Iterable<LifecycleState>) => STATES.filter((s) => new Set(states).has(s)).join(', ');

/** What one verb breaks over the journals, once its writer is known to exist. */
const breachesOf = (v: Verb, writer: Writer, journals: Record<string, Event[]>) => {
  const out: string[] = [];
  const outside = new Set<LifecycleState>();
  const accepted = new Set<LifecycleState>();
  const reads = new Set<LifecycleState>();
  for (const events of Object.values(journals)) {
    const state = fold(TASK, events);
    const now = lifecycleOf(state);
    const listed = v.from.includes(now);
    if (writer.refusal(TASK, state) !== undefined) continue;
    if (!listed) {
      outside.add(now);
      continue;
    }
    accepted.add(now);
    const next = lifecycleOf(fold(TASK, [...events, writer.entry]));
    if (next !== v.to) reads.add(next);
  }
  if (outside.size) out.push(`${v.verb} journals in ${inOrder(outside)}, which it is not taken from`);
  if (reads.size) out.push(`${v.verb} journalled: the next pass reads ${inOrder(reads)}, not ${v.to}`);
  const never = v.from.filter((s) => !accepted.has(s));
  if (never.length) out.push(`${v.verb} is never accepted in ${inOrder(never)}, which its data lists`);
  return out satisfies string[];
};

/**
 * Where a person's verbs and their data disagree, over the journals given: each breach a sentence naming the verb, the state and what
 * the data says of it. None, at shipped defaults.
 */
const verbBreaches = (verbs: readonly Verb[], writes: Record<string, Writer>, journals: Record<string, Event[]>) =>
  verbs.flatMap((v) => {
    const writer = writes[v.verb];
    if (!writer) return [`${v.verb} has no writer: nothing journals it`];
    if (writer.entry.kind !== v.entry) return [`${v.verb} journals \`${writer.entry.kind}\`, not the \`${v.entry}\` its data names`];
    return breachesOf(v, writer, journals);
  }) satisfies string[];

const copy = () => VERBS.map((v) => ({ ...v, from: [...v.from] })) satisfies Verb[];
const planted = (verb: string, change: Partial<Verb>) => copy().map((v) => (v.verb === verb ? { ...v, ...change } : v)) satisfies Verb[];

test("each verb's refusal is the lifecycle's move: taken exactly where `verbMove` takes it", () => {
  const WORDLESS = new Set(['answer']);
  const breaches: string[] = [];
  for (const v of VERBS)
    for (const [name, events] of Object.entries(ALL)) {
      const state = fold(TASK, events);
      const taken = 'to' in verbMove(v.verb, lifecycleOf(state));
      const refused = WRITES[v.verb]?.refusal(TASK, state) !== undefined;
      if (taken === refused && !(taken && WORDLESS.has(v.verb) && !state.attempts.at(-1)?.nativeId))
        breaches.push(`${v.verb} in '${name}': the lifecycle ${taken ? 'takes' : 'refuses'} it and its refusal says the opposite`);
    }
  assert.deepEqual(breaches, []);
});

test('at shipped defaults, every verb is taken exactly from the states its data lists, and leads where its data says', () => {
  assert.deepEqual(verbBreaches(VERBS, WRITES, ALL), []);
  const read = new Set(Object.values(ALL).map((events) => lifecycleOf(fold(TASK, events))));
  assert.deepEqual(
    STATES.filter((s) => !read.has(s)),
    [],
    'every state is read by some journal',
  );
});

/** A row of the table: its name and the planted fixture it holds the checker to. */
type Row = { name: string; run: () => void };

const REFUSED: Row[] = [
  {
    name: 'REFUSED: a state the data lists and the shipped move does not take is said, as a verb never taken there',
    run: () => {
      const from = [...VERBS.find((v) => v.verb === 'requestStop')!.from, 'completed' as const];
      assert.deepEqual(verbBreaches(planted('requestStop', { from }), WRITES, ALL), [
        'requestStop is never accepted in completed, which its data lists',
      ]);
    },
  },
  {
    name: 'REFUSED: a verb whose data names another state than the one its entry makes the next pass read',
    run: () => {
      assert.deepEqual(verbBreaches(planted('close', { to: 'submitted' }), WRITES, ALL), [
        'close journalled: the next pass reads ending, not submitted',
      ]);
    },
  },
  {
    name: 'REFUSED: a refusal that lets a verb journal where it is not taken from',
    run: () => {
      const writes = { ...WRITES, requestStop: { ...WRITES.requestStop, refusal: () => undefined } };
      assert.deepEqual(verbBreaches(VERBS, writes, ALL), [
        'requestStop journals in stopping, completed, failed, canceled, which it is not taken from',
      ]);
    },
  },
  {
    name: 'REFUSED: a verb in the data with no writer, a writer whose entry is another kind',
    run: () => {
      const extra: Verb = { verb: 'reopen', entry: 'input', by: 'person', from: ['completed'], to: 'submitted', guard: 'awaitsWord' };
      assert.deepEqual(verbBreaches([...copy(), extra], WRITES, ALL), ['reopen has no writer: nothing journals it']);
      const writes = { ...WRITES, close: { ...WRITES.close, entry: { kind: 'input', at: at(9 * S), text: 'go on' } as Event } };
      assert.deepEqual(verbBreaches(VERBS, writes, ALL), ['close journals `input`, not the `closed` its data names']);
    },
  },
];

describe('REFUSED: verbBreaches says each way a verb and its data can disagree, and nothing else', () => {
  for (const row of REFUSED) test(row.name, row.run);
});
