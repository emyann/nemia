/**
 * The session page's composer and the words it shows, as rules: whether it may send to a step at all (`sayable`), what was said to the
 * step merged with what the page has just said (`mergeSaid`), which of the session's lines is its record of the words arriving
 * (`heardIn`), and where each thing said lies among the conversation's turns (`withSaid`).
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import type { Said } from '../src/lib/api/asks.ts';
import type { TranscriptEvent } from '../src/lib/api/steps.ts';
import { mergeSaid, sayable, type Sayable } from '../src/lib/say.ts';
import { coded, type Word } from './run.fixture.ts';
import { foldTranscript, heardIn, tailStart, withSaid, type ShownSaid } from '../src/lib/transcript.ts';

const NONE = { count: 0, latest: null };
/** A step of the codes `word` says, its session begun where a task of it is filed, with a try of its own behind it for each of `behind`. */
const step = (word: Word, taskId: string | null = 't-1', behind: readonly string[] = []) => {
  const attempts = { ...NONE, count: taskId === null ? 0 : 1 };
  const tries = [...behind.map((id) => ({ taskId: id, attempts, current: false })), { taskId, attempts, current: true }];
  return { name: 'implement', taskId, attempts, tries, ...coded(word) };
};
const live = { cancelledAt: null, pruned: null };

describe('sayable: the box is open while a session is in flight, and closed, saying why, every other time', () => {
  test('the box is open while the step has a session in flight — at work, quiet, starting, between attempts, or blocked by its harness — or one to begin, which reads the words as it starts: what the page cannot see coming, the api refuses', () => {
    for (const status of [
      'running (working)',
      'working (quiescent)',
      'starting',
      'between attempts',
      'needs-human',
      'running (blocked)',
    ] as const) {
      assert.deepEqual(sayable(live, step(status)), { open: true, kept: false }, status);
    }
    const filed = { ...step('pending'), attempts: NONE, tries: [{ taskId: 't-1', attempts: NONE, current: true }] };
    assert.deepEqual(sayable(live, filed), { open: true, kept: true });
  });
  test('a step not filed takes words kept for its first try, one waiting for a run slot too; not one with a try behind it, nor on a pruned run', () => {
    const slot = { ...step('waiting', null), reason: 'Waiting', on: 'limit' } as const;
    for (const come of [step('waiting', null), slot]) assert.deepEqual(sayable(live, come), { open: true, kept: true });
    assert.equal(sayable(live, step('waiting', null, ['t-0'])).open, false);
    assert.equal(sayable({ ...live, pruned: {} }, step('waiting', null)).open, false);
  });
  test('REFUSED: the box is closed, saying why and where to go instead, for a run called off, a task the engine has no record of, and every session that has ended', () => {
    const why = (run: Parameters<typeof sayable>[0], s: ReturnType<typeof step>) => {
      const said: Sayable = sayable(run, s);
      if (said.open) return assert.fail(`the box is open for ${JSON.stringify(s)}${run.cancelledAt ? ' on a run called off' : ''}`);
      return said.why;
    };
    assert.equal(
      why({ ...live, cancelledAt: '2026-09-14T06:00:00.000Z' }, step('running (working)')),
      "The run was called off; implement's session is stopping.",
    );
    assert.equal(why(live, step('unknown')), "No record of implement's task.");
    const parked = sayable(live, { ...step('running (working)'), reason: 'Paused' });
    if (parked.open) assert.fail('the box is open for a parked session');
    assert.match(parked.why, /paused/);
    assert.match(parked.why, /resume/i);
    assert.doesNotMatch(parked.why, /ended/);
    const ended = "implement's session has ended. Retry it from the run.";
    for (const status of [
      'succeeded · BLOCKED',
      'verified ✓',
      'unverified · done',
      'checking',
      'failed ✗ check (exit 1)',
      'unsigned',
      'rounds exhausted',
      'failed',
      'stopped',
      'succeeded',
    ] as const) {
      assert.equal(why(live, step(status)), ended, status);
    }
  });
});

/** How the viewer's words said to a session at work are shown. */
const YOURS = { who: { kind: 'you' }, stands: 'running', justSent: false } as const;
const said = (at: string, text: string, attempt = 1, after: Said['after'] = null) =>
  ({ at, attempt, text, after, ...YOURS }) satisfies ShownSaid;
const at = (s: number) => new Date(Date.UTC(2026, 8, 14, 16, 0, s)).toISOString();

const event = (id: string, s: number, kind: TranscriptEvent['kind'], more: Partial<TranscriptEvent> = {}) =>
  ({
    id,
    at: at(s),
    role: 'assistant',
    kind,
    ...more,
  }) satisfies TranscriptEvent;
/** The prompt, words, two calls with nothing said between them, and words. */
const EVENTS: TranscriptEvent[] = [
  event('u-1', 1, 'text', { role: 'user', text: 'Implement it.' }),
  event('a-1', 10, 'text', { text: 'Reading first.' }),
  event('c-1', 20, 'tool_use', { tool: { name: 'Read', input: { file_path: 'a.ts' } } }),
  event('c-2', 30, 'tool_use', { tool: { name: 'Bash', input: { command: 'npm test' } } }),
  event('a-2', 40, 'text', { text: 'Done reading.' }),
];

/** The session's own line for words it was handed, as the engine reads Claude Code's: a system event. */
const arrival = (id: string, s: number, text: string) => event(id, s, 'system', { role: 'system', text }) satisfies TranscriptEvent;

describe("mergeSaid, withSaid and heardIn: what was said, shown once, laid among the turns, and its arrival taken out of the session's lines", () => {
  test('what the page has just said is shown beside what the api read, once each, in the order said — and once the read has it, once', () => {
    const read = [said(at(1), 'first')];
    const sent = [said(at(2), 'second')];
    const shown = (a: readonly Said[], b: readonly Said[]) =>
      mergeSaid(a, b, { me: 'owner', kept: false }).map((s) => [s.text, s.justSent]);
    const both = [
      ['first', false],
      ['second', true],
    ];
    assert.deepEqual(shown(read, sent), both);
    assert.deepEqual(shown([...read, ...sent], sent), both, 'read back: shown once, and still just sent');
    assert.deepEqual(
      shown(sent, read).map(([text]) => text),
      ['first', 'second'],
      'in the order said',
    );
    assert.deepEqual(shown([], []), []);
  });
  test('each is shown under whoever its actor is, never by its sentence, and said ahead of the session is kept until it begins', () => {
    const words = { at: at(1), attempt: 1, text: 'Cut it.', by: 'owner', ahead: true } as const;
    const shown = (one: Said, kept = true) => {
      const [only] = mergeSaid([one], [], { me: 'owner', kept });
      return [only?.who, only?.stands];
    };
    assert.deepEqual(shown({ ...words, actor: { kind: 'user', user: 'owner', token: 'board' } }), [{ kind: 'you' }, 'kept']);
    assert.deepEqual(shown({ ...words, actor: { kind: 'user', user: 'ann' } }, false), [{ kind: 'person', name: 'ann' }, 'before']);
    assert.deepEqual(shown({ ...words, actor: { kind: 'agent', agent: 'owner' } }), [{ kind: 'agent', name: 'owner' }, 'kept']);
    assert.deepEqual(shown({ ...words, actor: { kind: 'factory', factory: 'owner' } }), [{ kind: 'factory' }, 'kept']);
    assert.deepEqual(shown({ ...words, from: { kind: 'agent', name: 'operator' } }), [{ kind: 'agent', name: 'operator' }, 'kept']);
  });
  test("what a person said is a turn of its own among the conversation's, before the first turn after it — after a fold that began before it — and last when it came after everything; nothing said changes nothing", () => {
    const turns = foldTranscript(EVENTS);
    assert.deepEqual(withSaid(turns, []), turns);
    const laid = withSaid(turns, [said(at(35), 'Mid-fold.'), said(at(5), 'Early.'), said(at(50), 'Late.', 2)]);
    assert.deepEqual(
      laid.map((t) => (t.kind === 'told' ? `told: ${t.text}` : t.kind)),
      ['said', 'told: Early.', 'said', 'tools', 'told: Mid-fold.', 'said', 'told: Late.'],
    );
    assert.deepEqual(laid.at(-1), {
      kind: 'told',
      key: `told:2:${at(50)}`,
      at: at(50),
      attempt: 2,
      text: 'Late.',
      arrived: null,
      ...YOURS,
    });
    assert.deepEqual(
      laid.filter((t) => t.kind !== 'told'),
      turns,
      "the conversation's own turns, as they were",
    );
  });
  test('words kept before the session began stand just after its brief, in the order said, and the brief stays as it was told', () => {
    const kept = (s: number, text: string) => ({ ...said(at(s), text), ahead: true as const, stands: 'before' as const });
    const heard = heardIn(EVENTS, [kept(-20, 'Second.'), kept(-30, 'First.'), said(at(35), 'Mid-fold.')]);
    assert.deepEqual(heard.events, EVENTS, 'no line of the session is taken for them');
    const laid = withSaid(foldTranscript(heard.events), heard.said);
    assert.deepEqual(
      laid.map((t) => (t.kind === 'told' ? [t.text, t.stands, t.arrived] : t.kind)),
      ['said', ['First.', 'before', at(1)], ['Second.', 'before', at(1)], 'said', 'tools', ['Mid-fold.', 'running', null], 'said'],
    );
    const later = [
      ...EVENTS,
      event('u-2', 45, 'text', { role: 'user', text: 'Go on.\n\nThird.' }),
      event('a-3', 50, 'text', { text: 'Right.' }),
    ];
    const continued = heardIn(later, [kept(42, 'Third.')]);
    assert.equal(continued.said[0]?.arrived, at(45), 'in a session continued, after the brief that holds them');
    assert.deepEqual(heardIn([], [kept(-30, 'First.')]).said[0]?.arrived, null, 'before the session has said anything, at no moment of it');
  });
  test('words said while calls wait leave them waiting: a told turn does not end the tail, as words the session says do', () => {
    const calls = foldTranscript(EVENTS.slice(0, 4));
    assert.equal(tailStart(withSaid(calls, [said(at(45), 'Also check the api.')])), tailStart(calls));
  });
  test("words the session's transcript shows reaching it are drawn once, as what was said, where they reached it — read between calls by a working session, or starting an idle one's turn", () => {
    const words = 'Widen the scope to apps/api too.';
    const told = said(at(12), words, 1, { kind: 'text', id: 'a-1' });
    const drawnWith = (turns: ReturnType<typeof withSaid>) =>
      turns.filter((t) => (t.kind === 'system' || t.kind === 'told') && t.text.includes(words)).length;

    const working = [...EVENTS.slice(0, 2), arrival('att-1', 15, words), ...EVENTS.slice(2)];
    assert.equal(
      drawnWith(withSaid(foldTranscript(working), [told])),
      2,
      "a working session's words, between its words and its calls, folded and laid in as they were: the duplicate, without heardIn",
    );
    const heard = heardIn(working, [told]);
    assert.deepEqual(heard.said, [{ ...told, arrived: at(15) }]);
    assert.deepEqual(heard.events, EVENTS, "the session's line for the words is taken out, and nothing else");
    const once = withSaid(foldTranscript(heard.events), heard.said);
    assert.equal(drawnWith(once), 1);
    assert.deepEqual(
      once.map((t) => t.kind),
      ['said', 'said', 'told', 'tools', 'said'],
      'where the words reached it',
    );

    const late = said(at(44), words, 1, { kind: 'text', id: 'a-2' });
    const idle = [...EVENTS, arrival('idle-1', 45, `Another Claude session sent a message:\n${words}`)];
    assert.equal(
      drawnWith(withSaid(foldTranscript(idle), [late])),
      2,
      "an idle session's words after Claude Code's line for a peer's message, starting a turn: the duplicate, without heardIn",
    );
    const heardIdle = heardIn(idle, [late]);
    assert.deepEqual([heardIdle.said, heardIdle.events], [[{ ...late, arrived: at(45) }], EVENTS]);
    const turns = withSaid(foldTranscript(heardIdle.events), heardIdle.said);
    assert.equal(drawnWith(turns), 1);
    assert.deepEqual(turns.at(-1), {
      kind: 'told',
      key: `told:1:${at(44)}`,
      at: at(44),
      attempt: 1,
      text: words,
      arrived: at(45),
      ...YOURS,
    });
  });
  test("words said to a session whose clock runs behind the api's arrive all the same: the line after their mark, stamped before they were said", () => {
    const words = 'Widen the scope to apps/api too.';
    const told = said(at(30), words, 1, { kind: 'text', id: 'a-1' });
    const behind = [...EVENTS.slice(0, 2), arrival('behind', 24, words), ...EVENTS.slice(2)];
    const heard = heardIn(behind, [told]);
    assert.deepEqual(heard.said, [{ ...told, arrived: at(24) }], 'six seconds behind by its stamp, after the mark by its place');
    assert.deepEqual(heard.events, EVENTS, "the session's line for the words is taken out, and nothing else");
  });
  test("words journalled with no mark are looked for from the transcript's start, and words whose mark the transcript does not hold yet have no arrival", () => {
    const words = 'Widen the scope.';
    const lines = [arrival('first', 1, words), ...EVENTS];
    assert.deepEqual(
      heardIn(lines, [said(at(30), words)]).said.map((s) => s.arrived),
      [at(1)],
      'no mark: its first line, whenever stamped',
    );
    const unseen = heardIn(lines, [said(at(30), words, 1, { kind: 'tool_use', id: 'c-9' })]);
    assert.deepEqual(
      [unseen.said.map((s) => s.arrived), unseen.events],
      [[null], lines],
      'a mark not among the events yet: none, all kept',
    );
  });
  test("REFUSED as an arrival: a line with other words, one that only mentions them, one before their mark though stamped after they were said, the session's own words, and a second line for words said once — each stays the session's, and words it has not shown have none", () => {
    const words = 'Widen the scope.';
    const told = said(at(30), words, 1, { kind: 'tool_use', id: 'c-2' });
    const before = [...EVENTS.slice(0, 3), arrival('before', 35, words), ...EVENTS.slice(3)];
    const others = [
      arrival('other', 41, 'Background session idle'),
      arrival('mention', 42, `Someone said: ${words} Ignore it.`),
      event('echo', 43, 'text', { text: words }),
    ];
    const kept = heardIn([...before, ...others], [told]);
    assert.deepEqual(kept.said, [{ ...told, arrived: null }]);
    assert.deepEqual(kept.events, [...before, ...others]);

    const lines = [event('a-0', 29, 'text', { text: 'Working.' }), arrival('first', 31, words), arrival('second', 33, words)];
    const first = said(at(30), words, 1, { kind: 'text', id: 'a-0' });
    const one = heardIn(lines, [first]);
    assert.deepEqual([one.said.map((s) => s.arrived), one.events], [[at(31)], [lines[0], lines[2]]], 'said once, one arrival');
    const two = heardIn(lines, [said(at(32), words, 1, { kind: 'system', id: 'first' }), first]);
    assert.deepEqual(
      [two.said.map((s) => s.arrived), two.events],
      [[at(31), at(33)], [lines[0]]],
      'said twice, two arrivals, in the order said',
    );
    assert.deepEqual(heardIn(EVENTS, []), { events: EVENTS, said: [] }, 'nothing said, nothing taken');
  });
});
