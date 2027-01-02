/**
 * A chat projected from fixtures, as tables of its pure functions: `projectChat` — the agent's words and tool calls, the session line
 * between attempts, the keeper's words as markers and the person's as their own once a mark claims the said, a stopped turn — a page
 * across the session line and the pages it refuses (`chatPage`), the stream's cursor and the cursors it refuses (`readChatCursor`,
 * `sourcesAt`, `changedSince`), the presence in each state and in several at once (`presenceOf`); and her asks — what an ask is and
 * which board draws it (`askOf`, `drawnAsk`, `askEvent`), a permission keyed by its own call (`askKey`), the answer its held call
 * takes and the picks it refuses (`answerFor`), and what an answer is owed (`askDue`, `askWords`). The chat on the engine's stand-in,
 * written to, read and carried by the keeper, is told in `test/nemia-chat.test.ts`.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import {
  answerFor,
  answeredBefore,
  askDue,
  askEvent,
  askKey,
  askOf,
  askWords,
  asksWaiting,
  changedSince,
  chatCursor,
  chatPage,
  cursorOf,
  drawnAsk,
  framedFor,
  SPEAKER_NAME_MAX,
  speakerNameRefusal,
  presenceOf,
  projectChat,
  readChatCursor,
  sameWords,
  sourcesAt,
  spanned,
  offsetAfter,
  type AskQuestion,
  type ChatEvent,
  type ChatSources,
  type SourceEvent,
  type TaskSpan,
  withEvents,
} from './chat.ts';

const at = (s: number) => new Date(Date.UTC(2026, 9, 15, 12, 0, s)).toISOString();

const text = (id: string, s: number, words: string, role: SourceEvent['role'] = 'assistant') =>
  ({
    id,
    at: at(s),
    role,
    kind: 'text',
    text: words,
  }) satisfies SourceEvent;
const use = (id: string, s: number, name: string, input: unknown) =>
  ({
    id,
    at: at(s),
    role: 'assistant',
    kind: 'tool_use',
    tool: { name, input },
  }) satisfies SourceEvent;
const result = (id: string, s: number, isError = false) =>
  ({
    id,
    at: at(s),
    role: 'user',
    kind: 'tool_result',
    result: { text: 'out', isError },
  }) satisfies SourceEvent;

/** Two sessions: the first says hello, runs a command and fails one; the second answers after a restart. */
const twoSessions = (over: Partial<ChatSources> = {}) =>
  ({
    sessions: [
      {
        attempt: 1,
        startedAt: at(0),
        events: [
          text('a1', 1, 'Hello.'),
          use('u1', 2, 'Bash', { command: 'nemia get runs' }),
          result('u1', 4),
          use('u2', 5, 'Read', { file_path: '/x' }),
          result('u2', 5, true),
          text('h1', 6, 'the person wrote this', 'user'),
        ],
      },
      { attempt: 2, startedAt: at(10), events: [text('a2', 11, 'Back.')] },
    ],
    said: [],
    outbox: [],
    delivered: [],
    stops: [],
    asks: [],
    answers: [],
    closed: [],
    phase: 'idle',
    ...over,
  }) satisfies ChatSources;

const shape = (events: readonly ChatEvent[]) =>
  events.map((e) => (e.kind === 'message' ? `${e.from}:${e.text}` : e.kind === 'call' ? `call:${e.state}:${e.sentence}` : e.kind));

/** One question as the runtime says her call asked it: a recommended choice marked in its label, as the question tool asks. */
const RAW = {
  id: 'call-1',
  at: '2026-10-16T18:02:00.000Z',
  questions: [
    {
      question: 'What does the board show as an old closeout’s one line?',
      header: 'Summary',
      options: [
        { label: 'Cut it on read (Recommended)', description: 'The first line, cut at a word to 120 characters.' },
        { label: 'First line as it is', description: 'The board cuts it by its layout.' },
      ],
      multiSelect: false,
    },
  ],
};

/** The same question with no explanation on either choice: her proposal's two actions. */
const ACTIONS = {
  ...RAW,
  questions: [{ ...RAW.questions[0], options: RAW.questions[0].options.map((o) => ({ ...o, description: '' })) }],
};

/** One ask of several questions, as her several-question ask arrives. */
const MANY = { ...RAW, questions: [RAW.questions[0], { ...RAW.questions[0], question: 'And the values?', header: 'Values' }] };

/** A call of her session's that would prompt a person, as the runtime holds it: its one question, its choices and its facts. */
const PERMISSION = {
  id: 'toolu-1',
  at: '2026-10-16T18:03:00.000Z',
  kind: 'permission' as const,
  questions: [
    {
      question: 'Run git push origin main',
      header: 'Permission',
      options: [
        { label: 'Allow once', description: 'Run it this once.' },
        { label: 'Always allow', description: 'Run it, and calls like it, without asking.' },
        { label: 'Deny', description: 'Do not run it.' },
      ],
      multiSelect: false,
    },
  ],
  permission: { tool: 'Bash', command: 'git push origin main', title: 'Run git push origin main', always: true, defaultToNo: false },
};

/** The sources of a chat holding nothing but `over`. */
const sources = (over: Partial<ChatSources> = {}) =>
  ({
    sessions: [],
    said: [],
    outbox: [],
    delivered: [],
    stops: [],
    asks: [],
    answers: [],
    closed: [],
    phase: 'idle',
    ...over,
  }) satisfies ChatSources;

/** That `f` refuses (`Invalid`), its details carrying exactly `cause`. */
const refusedBy = (f: () => unknown, cause: { reason: string; field: string }) =>
  assert.throws(f, (err: Error & { _tag?: string; details?: unknown }) => {
    assert.equal(err._tag, 'Invalid', err.message);
    assert.deepEqual(err.details, { causes: [cause] });
    return true;
  });

describe("`projectChat`: what the board draws of her sessions, the keeper's words and the person's", () => {
  test("history across two sessions: the agent's words and calls, a line between them, newest last, and no user line", () => {
    assert.deepEqual(shape(projectChat(twoSessions())), [
      'agent:Hello.',
      'call:done:Bash: nemia get runs',
      'call:error:Read: /x',
      'session',
      'agent:Back.',
    ]);
    const three = twoSessions();
    three.sessions = [...three.sessions, { attempt: 3, startedAt: at(20), events: [] }];
    assert.equal(projectChat(three).filter((e) => e.kind === 'session').length, 2, 'three sessions, two lines');
  });
  test('a call done carries its duration; the last one open is running, or waits where the task needs the person', () => {
    const done = projectChat(twoSessions()).find((e) => e.kind === 'call');
    assert.equal(done?.kind === 'call' && done.fact, '2.0 s');
    const open = (phase: ChatSources['phase']) =>
      projectChat({
        ...twoSessions(),
        sessions: [{ attempt: 1, startedAt: at(0), events: [use('u9', 1, 'Bash', {}), use('u8', 2, 'Bash', {})] }],
        phase,
      }).map((e) => (e.kind === 'call' ? e.state : ''));
    assert.deepEqual(open('working'), ['pending', 'running']);
    assert.deepEqual(open('needs-human'), ['pending', 'waits']);
  });
  test("the words the person's text is framed in are the approved sentence, to the letter", () => {
    assert.equal(framedFor({ kind: 'person' }, 'Merge it.'), 'The person writes from the board: Merge it.');
    assert.equal(framedFor({ kind: 'person' }, ''), 'The person writes from the board: ');
  });
  test("the keeper's words are a marker after the event they followed; a said a mark claims is the person's message with their text", () => {
    const framed = framedFor({ kind: 'person' }, 'Merge it.');
    const said = [
      { at: at(3), attempt: 1, text: 'Woken: gate on 473Y\nmore lines', after: { kind: 'tool_use', id: 'u1' } },
      { at: at(12), attempt: 2, text: framed, after: { kind: 'text', id: 'a2' } },
    ];
    const outbox = [{ id: 'o1', at: at(11), text: 'Merge it.' }];
    const claimed = projectChat(twoSessions({ said, outbox, delivered: [{ id: 'o1', said: at(12), attempt: 2 }] }));
    assert.deepEqual(shape(claimed), [
      'agent:Hello.',
      'call:done:Bash: nemia get runs',
      'keeper:Woken: gate on 473Y',
      'call:error:Read: /x',
      'session',
      'agent:Back.',
      'person:Merge it.',
    ]);
    assert.equal(claimed.at(-1)?.kind === 'message' && claimed.at(-1)?.id, 'p:o1');
    const swapped = projectChat(twoSessions({ said, outbox, delivered: [{ id: 'o1', said: at(3), attempt: 1 }] }));
    assert.deepEqual(
      shape(swapped).filter((s) => !s.startsWith('call') && s !== 'session'),
      ['agent:Hello.', 'person:Merge it.', 'agent:Back.', `keeper:${framed}`],
    );
  });
  test("an outbox entry no said carries yet is the person's, undelivered, last", () => {
    const events = projectChat(twoSessions({ outbox: [{ id: 'o2', at: at(30), text: 'Are you there?' }] }));
    assert.deepEqual(events.at(-1), { kind: 'message', id: 'p:o2', at: at(30), from: 'person', text: 'Are you there?', delivered: null });
  });
  test('a marked entry no said carries stands at its own time, as an import that lost its marks leaves it, and one unmarked stays last', () => {
    const outbox = [
      { id: 'o1', at: at(3), text: 'Merge it.' },
      { id: 'o2', at: at(4), text: 'Are you there?' },
    ];
    const said = [{ at: at(5), attempt: 1, text: 'Merge it, framed', after: { kind: 'text' as const, id: 'h1' } }];
    const events = projectChat(twoSessions({ outbox, said, delivered: [{ id: 'o1', said: at(3), attempt: 1 }] }));
    assert.deepEqual(shape(events), [
      'agent:Hello.',
      'call:done:Bash: nemia get runs',
      'person:Merge it.',
      'call:error:Read: /x',
      'keeper:Merge it, framed',
      'session',
      'agent:Back.',
      'person:Are you there?',
    ]);
  });
  test("an agent's entry is a peer's message under its name, delivered or not, and never the person's", () => {
    const from = { kind: 'agent' as const, name: 'operator' };
    const outbox = [{ id: 'o3', at: at(30), text: 'I approved the gate.', from }];
    const waiting = projectChat(twoSessions({ outbox }));
    assert.deepEqual(waiting.at(-1), {
      kind: 'message',
      id: 'p:o3',
      at: at(30),
      from: 'peer',
      name: 'operator',
      text: 'I approved the gate.',
      delivered: null,
    });
    const said = [{ at: at(31), attempt: 2, text: framedFor(from, 'I approved the gate.'), after: { kind: 'text' as const, id: 'a2' } }];
    const delivered = projectChat(twoSessions({ outbox, said, delivered: [{ id: 'o3', said: at(31), attempt: 2 }] }));
    assert.deepEqual(
      delivered.find((e) => e.id === 'p:o3'),
      { kind: 'message', id: 'p:o3', at: at(30), from: 'peer', name: 'operator', text: 'I approved the gate.', delivered: at(31) },
    );
    assert.ok(![...waiting, ...delivered].some((e) => e.kind === 'message' && e.from === 'person' && e.text === 'I approved the gate.'));
  });
  test("a turn the person stopped is the keeper's quiet marker, in its place in time, and no new kind of event", () => {
    const stopped = twoSessions({ stops: [{ at: at(3), attempt: 1 }] });
    assert.deepEqual(shape(projectChat(stopped)), [
      'agent:Hello.',
      'call:done:Bash: nemia get runs',
      'keeper:Stopped',
      'call:error:Read: /x',
      'session',
      'agent:Back.',
    ]);
    const marker = projectChat(stopped).find((e) => e.kind === 'message' && e.from === 'keeper');
    assert.deepEqual(marker, { kind: 'message', id: 'x:1:' + at(3), at: at(3), from: 'keeper', text: 'Stopped' });
    assert.deepEqual(
      [...new Set(projectChat(stopped).map((e) => e.kind))].sort(),
      ['call', 'message', 'session'],
      'no sixth kind of chat event appears',
    );
    const later = twoSessions({ stops: [{ at: at(12), attempt: 2 }] });
    assert.deepEqual(shape(projectChat(later)).at(-1), 'keeper:Stopped', "a stop after a session's last event stands at its end");
  });
  test('words a person wrote into her own face are drawn as theirs; words the host pushed on her input are not drawn twice', () => {
    const face = twoSessions();
    const [first, second] = face.sessions;
    face.sessions = [
      first,
      { ...second, events: [{ ...text('p1', 12, 'from my phone', 'user'), origin: { kind: 'human' } }, ...second.events] },
    ];
    assert.ok(shape(projectChat(face)).includes('person:from my phone'), 'the board reads as one conversation');
    const pushed = twoSessions({ outbox: [{ id: 'o1', at: at(11), text: 'Hi' }] });
    const [one, two] = pushed.sessions;
    pushed.sessions = [one, { ...two, events: [...two.events, text('p2', 12, 'Hi', 'user')] }];
    assert.deepEqual(
      shape(projectChat(pushed)).filter((w) => w === 'person:Hi'),
      ['person:Hi'],
      'one sent message is one bubble',
    );
  });
});

describe('`chatPage`: a page across the session line, and the pages it refuses', () => {
  test('a page across the session line holds the line, and gives the id of the page before it; the first page has none', () => {
    const events = projectChat(twoSessions());
    const last = chatPage(events, undefined, 2);
    assert.deepEqual(shape(last.events), ['session', 'agent:Back.']);
    const older = chatPage(events, last.before ?? undefined, 10);
    assert.deepEqual(shape(older.events), ['agent:Hello.', 'call:done:Bash: nemia get runs', 'call:error:Read: /x']);
    assert.equal(older.before, null);
  });
  test('REFUSED: a page of a size that is none, or before an id the chat does not hold', () => {
    const events = projectChat(twoSessions());
    for (const limit of [0, 201, 1.5]) refusedBy(() => chatPage(events, undefined, limit), { reason: 'FieldValueInvalid', field: 'limit' });
    refusedBy(() => chatPage(events, 'nope', 5), { reason: 'FieldValueNotFound', field: 'before' });
  });
});

describe("the chat's cursor: it round-trips, says what changed since it, reads an older one, and refuses one no read gave", () => {
  test('a cursor round-trips, and what changed since it is the new events and those whose delivery changed', () => {
    const outbox = [{ id: 'o1', at: at(11), text: 'Hi' }];
    const before = twoSessions({ outbox });
    const cursor = chatCursor(cursorOf(before));
    assert.equal(cursor, '2.1.0.1.0.0.0.0.0');
    assert.deepEqual(readChatCursor(cursor), cursorOf(before));
    const now = twoSessions({
      outbox,
      said: [{ at: at(13), attempt: 2, text: framedFor({ kind: 'person' }, 'Hi'), after: { kind: 'text', id: 'a2' } }],
      delivered: [{ id: 'o1', said: at(13), attempt: 2 }],
    });
    const [first, second] = now.sessions;
    now.sessions = [first, { attempt: 2, startedAt: at(10), events: [...(second?.events ?? []), text('a3', 14, 'Hello again.')] }];
    const changed = changedSince(projectChat(sourcesAt(now, readChatCursor(cursor), cursor)), projectChat(now));
    assert.deepEqual(shape(changed), ['person:Hi', 'agent:Hello again.']);
    assert.equal(changed[0]?.kind === 'message' && changed[0].delivered, at(13));
  });
  test('a cursor of fewer counts than today, which a tab open across the deploy still carries, reads as one that had seen none of the rest', () => {
    const none = { said: 0, delivered: 0, stops: 0, asks: 0, answers: 0, closed: 0 };
    assert.deepEqual(readChatCursor('2.1.0.1.0'), { attempts: 2, events: 1, outbox: 1, ...none });
    assert.deepEqual(readChatCursor('2.1.0.1.0.0'), { attempts: 2, events: 1, outbox: 1, ...none });
    assert.deepEqual(readChatCursor('2.1.0.1.0.0.3.2'), { attempts: 2, events: 1, outbox: 1, ...none, asks: 3, answers: 2 });
    assert.deepEqual(readChatCursor('2.1.0.1.0.0.3.2.1'), {
      attempts: 2,
      events: 1,
      outbox: 1,
      ...none,
      asks: 3,
      answers: 2,
      closed: 1,
    });
  });
  test('a reader at a cursor taken before a stop is sent the Stopped line once, and not again', () => {
    const now = twoSessions({ stops: [{ at: at(3), attempt: 1 }] });
    const before = chatCursor({ ...cursorOf(now), stops: 0 });
    const changed = changedSince(projectChat(sourcesAt(now, readChatCursor(before), before)), projectChat(now));
    assert.deepEqual(shape(changed), ['keeper:Stopped']);
    const after = chatCursor(cursorOf(now));
    assert.deepEqual(changedSince(projectChat(sourcesAt(now, readChatCursor(after), after)), projectChat(now)), []);
  });
  for (const bad of ['', '1.2.3', 'a.b.c.d.e', '1.2.3.4.-1', '01.0.0.0.0', '1.0.0.0.0.0.0.0.0.0', '1.0.0.0.0.x'])
    test(`REFUSED: ${JSON.stringify(bad)} is no cursor, naming the fix`, () => {
      refusedBy(() => readChatCursor(bad), { reason: 'FieldValueInvalid', field: 'cursor' });
    });
  for (const [why, sources, cursor] of [
    ['counting more events than the chat holds', twoSessions(), '2.9.0.0.0'],
    ['counting more attempts than the chat holds', twoSessions(), '3.0.0.0.0'],
    ['counting a stop the chat does not hold', twoSessions({ stops: [] }), '2.1.0.0.0.1'],
    ['counting a mark of an ask’s call the chat does not hold', twoSessions(), '2.1.0.1.0.1.0.0.1'],
  ] as const)
    test(`REFUSED: a cursor ${why}`, () => {
      refusedBy(() => sourcesAt(sources, readChatCursor(cursor), cursor), { reason: 'FieldValueInvalid', field: 'cursor' });
    });
});

describe('`presenceOf`: down, up and idle, answering, waits on you, and unread after the mark, alone and at once', () => {
  test('presence in each state: down, up and idle, answering, waits on you, unread after the mark', () => {
    const events = projectChat(twoSessions());
    const none = { up: false, answering: false, waitsOnYou: 0, unread: 2, wakes: false, whyNot: null };
    assert.deepEqual(presenceOf(undefined, 0, events, undefined), none, 'no task: down');
    assert.deepEqual(presenceOf(undefined, 0, events, undefined, true), { ...none, wakes: true }, 'no task, and a message starts one');
    assert.deepEqual(presenceOf('succeeded', 0, events, undefined), none, 'settled: down');
    assert.deepEqual(presenceOf('pending', 0, events, undefined), none, 'not started: down');
    assert.deepEqual(presenceOf('idle', 0, events, { through: 'm:2:a2', at: at(40) }), { ...none, up: true, unread: 0 });
    assert.equal(presenceOf('working', 0, events, undefined).answering, true);
    assert.equal(presenceOf('quiescent', 0, events, undefined).answering, true);
    assert.equal(presenceOf('idle', 0, events, undefined).answering, false);
    assert.equal(presenceOf('idle', 3, events, undefined).waitsOnYou, 3);
    assert.equal(presenceOf('idle', 0, events, { through: 'm:1:a1', at: at(40) }).unread, 1, 'one of hers after the mark');
  });
  test("unread counts her messages alone: a keeper's marker and the person's own words after the mark are not unread", () => {
    const events = projectChat(
      twoSessions({
        said: [{ at: at(12), attempt: 2, text: 'Woken: gate on 473Y', after: { kind: 'text', id: 'a2' } }],
        outbox: [{ id: 'o1', at: at(30), text: 'Are you there?' }],
      }),
    );
    assert.deepEqual(shape(events).slice(-3), ['agent:Back.', 'keeper:Woken: gate on 473Y', 'person:Are you there?']);
    assert.equal(
      presenceOf('idle', 0, events, { through: 'm:1:a1', at: at(40) }).unread,
      1,
      'three messages follow the mark, one of them hers',
    );
  });
  test('unread survives a said drawn again under another id: the mark on a marker a delivery claimed counts from its own moment', () => {
    const said = [{ at: at(12), attempt: 2, text: framedFor({ kind: 'person' }, 'Merge it.'), after: { kind: 'text' as const, id: 'a2' } }];
    const outbox = [{ id: 'o1', at: at(11), text: 'Merge it.' }];
    const mark = { through: `k:2:${at(12)}`, at: at(13) };
    const marker = projectChat(twoSessions({ said, outbox }));
    assert.ok(
      marker.some((e) => e.id === mark.through),
      "unmarked, her words are drawn as the keeper's marker",
    );
    assert.equal(presenceOf('idle', 0, marker, mark).unread, 0, 'the person read through the marker');
    const claimed = projectChat(twoSessions({ said, outbox, delivered: [{ id: 'o1', said: at(12), attempt: 2 }] }));
    assert.ok(
      !claimed.some((e) => e.id === mark.through) && claimed.some((e) => e.id === 'p:o1'),
      "the delivery draws the same said as the person's message, under another id",
    );
    assert.equal(presenceOf('idle', 0, claimed, mark).unread, 0, 'the marked id is gone: count her messages after the mark was set');
  });
  test('presence in several states at once: answering, waits on you and unread', () => {
    const events = projectChat(twoSessions());
    assert.deepEqual(presenceOf('working', 2, events, { through: 't:1:u1', at: at(40) }), {
      up: true,
      answering: true,
      waitsOnYou: 2,
      unread: 1,
      wakes: false,
      whyNot: null,
    });
    assert.equal(
      presenceOf(undefined, 0, [], undefined, false, 'mend it').whyNot,
      'mend it',
      'the place says why a message does not start her',
    );
  });
});

describe('her asks: what an ask is and which board draws it, the answer its held call takes, and what an answer is owed', () => {
  test('an ask is read off the call as she asked it, each choice’s recommendation out of its label', () => {
    const ask = askOf(RAW);
    assert.deepEqual(ask.questions[0]?.options, [
      { label: 'Cut it on read', description: 'The first line, cut at a word to 120 characters.', recommended: true },
      { label: 'First line as it is', description: 'The board cuts it by its layout.', recommended: false },
    ]);
    assert.equal(ask.id, 'call-1');
    assert.equal(ask.questions[0]?.header, 'Summary');
  });
  test('which board draws an ask: her actions for one question that explains nothing, the form for one that does, the tabs for several', () => {
    assert.equal(drawnAsk(askOf(ACTIONS)), 'actions');
    assert.equal(drawnAsk(askOf(RAW)), 'form', 'one choice carrying an explanation is the form, not her two buttons');
    assert.equal(drawnAsk(askOf(MANY)), 'many');
    assert.equal(askEvent(askOf(ACTIONS), undefined).kind, 'proposal');
    assert.equal(askEvent(askOf(RAW), undefined).kind, 'question');
    assert.equal(askEvent(askOf(MANY), undefined).kind, 'question');
  });
  test('an ask is drawn in the chat with the person’s choice once they gave it, and before it with none', () => {
    const ask = askOf(RAW);
    const waiting = projectChat(sources({ asks: [ask] }));
    assert.deepEqual(
      waiting.map((e) => [e.kind, e.id]),
      [['question', 'q:call-1']],
    );
    assert.equal(asksWaiting(waiting), 1);
    assert.equal(presenceOf('idle', 2, waiting, undefined).waitsOnYou, 3, 'an unanswered ask joins the runs waiting on the person');
    const answered = projectChat(
      sources({
        asks: [ask],
        answers: [{ id: 'call-1', at: '2026-10-16T18:05:00.000Z', answers: { [RAW.questions[0].question]: 'Cut it on read' } }],
      }),
    );
    const drawn = answered[0];
    assert.equal(drawn?.kind === 'question' && drawn.chose?.[RAW.questions[0].question], 'Cut it on read');
    assert.equal(drawn?.kind === 'question' && drawn.choseAt, '2026-10-16T18:05:00.000Z');
    assert.equal(asksWaiting(answered), 0);
    assert.equal(presenceOf('idle', 2, answered, undefined).waitsOnYou, 2);
  });
  const question = RAW.questions[0].question;
  test('the answer a held call takes is keyed by the question’s own words, a multi-select joined and own words carried', () => {
    assert.deepEqual(answerFor(askOf(RAW), [{ question, labels: ['Cut it on read'] }]), { [question]: 'Cut it on read' });
    assert.deepEqual(answerFor(askOf(RAW), [{ question, words: 'Neither: cut it on write' }]), { [question]: 'Neither: cut it on write' });
    const multi: AskQuestion = { ...askOf(RAW).questions[0], multiSelect: true };
    assert.deepEqual(answerFor({ questions: [multi] }, [{ question, labels: ['Cut it on read', 'First line as it is'] }]), {
      [question]: 'Cut it on read, First line as it is',
    });
  });
  for (const [why, picks, reason] of [
    ['a question left out', [], 'FieldValueRequired'],
    ['no choice', [{ question, labels: [] }], 'FieldValueRequired'],
    ['a stray label', [{ question, labels: ['Something else'] }], 'FieldValueNotSupported'],
    ['blank words', [{ question, words: '   ' }], 'FieldValueRequired'],
    ['two for one', [{ question, labels: ['Cut it on read', 'First line as it is'] }], 'FieldValueInvalid'],
  ] as const)
    test(`REFUSED: picks that do not answer the ask: ${why}`, () => {
      refusedBy(() => answerFor(askOf(RAW), picks), { reason, field: `picks[${question}]` });
    });
  test('REFUSED: picks that leave a question of several out, naming it', () => {
    refusedBy(() => answerFor(askOf(MANY), [{ question, labels: ['Cut it on read'] }]), {
      reason: 'FieldValueRequired',
      field: 'picks[And the values?]',
    });
  });
  test('a permission is drawn as one, with the facts of the call it holds, and waits on the person until answered', () => {
    const ask = askOf(PERMISSION);
    assert.equal(ask.kind, 'permission');
    const drawn = askEvent(ask, undefined);
    assert.equal(drawn.kind, 'permission');
    assert.deepEqual(drawn.kind === 'permission' && drawn.permission, PERMISSION.permission);
    assert.equal(drawn.kind === 'permission' && drawn.call, 'toolu-1');
    const waiting = projectChat(sources({ asks: [ask] }));
    assert.equal(asksWaiting(waiting), 1, 'an unanswered permission joins the count her face shows');
    const answered = projectChat(
      sources({
        asks: [ask],
        answers: [{ id: 'toolu-1', at: '2026-10-16T18:04:00.000Z', answers: { [PERMISSION.questions[0].question]: 'Deny' } }],
      }),
    );
    assert.equal(asksWaiting(answered), 0);
  });
  test('two permissions of the same words are two asks: an answer to the one never answers the other', () => {
    const first = askOf(PERMISSION);
    const second = askOf({ ...PERMISSION, id: 'toolu-2' });
    assert.notEqual(askKey(first), askKey(second), 'a permission is keyed by its own call');
    assert.equal(sameWords([first], second), undefined, 'and is never merged into the one before it');
    const answers = [{ id: 'toolu-1', at: '2026-10-16T18:04:00.000Z', answers: { [PERMISSION.questions[0].question]: 'Allow once' } }];
    assert.equal(answeredBefore([first], answers, second), undefined, 'leave given to one call is no leave for the next');
    assert.equal(askKey(askOf(RAW)), askKey(askOf({ ...RAW, id: 'call-2' })), 'while a question is keyed by its words, as before');
  });
  test('an ask the runtime says no kind of is a question', () => {
    assert.equal(askOf(RAW).kind, 'question');
    assert.equal(askOf(RAW).permission, undefined);
    assert.equal(askOf({ ...RAW, kind: 'question' }).kind, 'question');
  });
  test('what an answer is owed: back through a call still open, as words where none is, and nothing where its call took it', () => {
    assert.equal(askDue(true, false), 'return');
    assert.equal(askDue(false, false), 'words');
    assert.equal(askDue(true, true), 'mark', 'a call that took the answer is owed nothing, whatever else is open');
    assert.equal(askDue(false, true), 'mark');
    assert.match(askWords(askOf(RAW), { [question]: 'Cut it on read' }), /You asked: .+ They answered: Cut it on read/);
  });
});

describe('`withEvents`: a session folded from pieces that overlap projects as the session read whole', () => {
  const whole = twoSessions();
  const [first, second] = whole.sessions;
  const listed = (events: readonly SourceEvent[]) =>
    ({
      ...whole,
      sessions: [{ ...first, events }, ...(second ? [second] : [])],
    }) satisfies ChatSources;
  const rows: [string, ChatSources, SourceEvent[][]][] = [
    ['events in pieces, in order', listed([]), [first.events.slice(0, 2), first.events.slice(2, 4), first.events.slice(4)]],
    ["a call's result after the call, which carries its id", listed(first.events.slice(0, 2)), [first.events.slice(2)]],
    ['a read and a moment that hold the same events', listed(first.events.slice(0, 3)), [first.events.slice(1, 5), first.events.slice(3)]],
  ];
  for (const [name, start, pieces] of rows)
    test(name, () => {
      const folded = pieces.reduce((s, piece, i) => withEvents(s, 1, piece, `c${i}`), start);
      assert.deepEqual(projectChat(folded), projectChat(whole));
      assert.deepEqual(changedSince(projectChat(start), projectChat(folded)), changedSince(projectChat(start), projectChat(whole)));
      assert.equal(chatCursor(cursorOf(folded)), chatCursor(cursorOf(whole)));
    });
  test('an attempt it holds no session of is left as it was', () => {
    assert.equal(withEvents(whole, 9, [text('z', 1, 'Lost.')], 'c'), whole);
  });
});

describe('`speakerNameRefusal`: the names an agent speaks under, by their characters, which its contract leaves to the code', () => {
  const taken = ['operator', 'run-x.design', 'nemia-ab12/design', 'a', '0_b', 'o'.repeat(SPEAKER_NAME_MAX)];
  const refused = ['Operator', '-op', '.op', '/op', 'a b', 'op@host'];
  for (const name of taken) test(`taken: ${JSON.stringify(name)}`, () => assert.equal(speakerNameRefusal(name), undefined));
  for (const name of refused)
    test(`REFUSED: ${JSON.stringify(name.slice(0, 20))}`, () => assert.equal(typeof speakerNameRefusal(name), 'string'));
});

/**
 * Her chat across two tasks, the second continuing the first's session: the first's one attempt says hello and is told words at 3,
 * delivered; the second's one attempt, which began at 20, holds the first's line again with its own time, then answers, and is told
 * words at 22; and a stop of each. `tasks` names how many of the three tasks are spanned.
 */
const acrossTasks = (tasks = 2) => {
  const first: TaskSpan = { task: 'nemia-1', offset: 0, attempts: [1], said: [{ at: at(3), attempt: 1, text: 'Hi', after: null }] };
  const second: TaskSpan = {
    task: 'nemia-2',
    offset: offsetAfter(first),
    attempts: [1],
    said: [{ at: at(22), attempt: 1, text: 'More', after: { kind: 'text', id: 'b1' } }],
  };
  const third: TaskSpan = { task: 'nemia-3', offset: offsetAfter(second), attempts: [1], said: [] };
  const spans = [first, second, third].slice(0, tasks);
  const outbox = [
    { id: 'o1', at: at(2), text: 'Hi' },
    { id: 'o2', at: at(21), text: 'More' },
  ];
  const delivered = [
    { id: 'o1', said: at(3), attempt: 1 },
    { id: 'o2', said: at(22), attempt: 1 },
  ];
  const stops = [
    { at: at(5), attempt: 1, task: 'nemia-1' },
    { at: at(25), attempt: 1, task: 'nemia-2' },
  ];
  const sessions = [
    { attempt: 1, startedAt: at(0), events: [text('a1', 4, 'Hello.')] },
    { attempt: 2, startedAt: at(20), events: [text('a1', 4, 'Hello.'), text('b1', 21, 'Back.')] },
    { attempt: 3, startedAt: at(30), events: [text('a1', 4, 'Hello.'), text('b1', 21, 'Back.'), text('c1', 31, 'Again.')] },
  ].slice(0, tasks);
  return {
    sessions,
    outbox,
    asks: [],
    answers: [],
    closed: [],
    phase: 'idle',
    ...spanned(spans, delivered, stops),
  } satisfies ChatSources;
};

describe('a chat across tasks: one history, a continued session drawn once, each task’s words and stops in their place', () => {
  const drawn = (sources: ChatSources) =>
    projectChat(sources).map((e) => (e.kind === 'message' ? `${e.from}:${e.text}` : e.kind === 'session' ? '—' : e.kind));
  test('two tasks are drawn as one history, in order, the second after a session line', () => {
    assert.deepEqual(drawn(acrossTasks()), [
      'person:Hi',
      'agent:Hello.',
      'keeper:Stopped',
      '—',
      'agent:Back.',
      'person:More',
      'keeper:Stopped',
    ]);
  });
  test('a continued session’s copy of its parent’s lines, timed before it began, is drawn once', () => {
    assert.equal(drawn(acrossTasks()).filter((w) => w === 'agent:Hello.').length, 1);
  });
  test('an earlier task’s delivered words are drawn where their said is, not at the end', () => {
    const events = projectChat(acrossTasks());
    assert.equal(
      events.findIndex((e) => e.id === 'p:o1'),
      0,
      'claimed by the first task’s said',
    );
    assert.equal(
      events.findIndex((e) => e.id === 'p:o2'),
      5,
      'claimed by the second task’s said, after her answer',
    );
  });
  test('the ids drawn are the same when a third task is appended', () => {
    const two = projectChat(acrossTasks(2)).map((e) => e.id);
    const three = projectChat(acrossTasks(3)).map((e) => e.id);
    assert.deepEqual(three.slice(0, two.length), two);
  });
  test('a stop is numbered by the task it names; one that names none by the last task holding its attempt', () => {
    const first: TaskSpan = { task: 'nemia-1', offset: 0, attempts: [1, 2], said: [] };
    const second: TaskSpan = { task: 'nemia-2', offset: 2, attempts: [1], said: [] };
    const stops = spanned(
      [first, second],
      [],
      [
        { at: at(1), attempt: 2, task: 'nemia-1' },
        { at: at(2), attempt: 1, task: 'nemia-2' },
        { at: at(3), attempt: 2 },
        { at: at(4), attempt: 1 },
      ],
    ).stops.map((st) => st.attempt);
    assert.deepEqual(stops, [2, 3, 2, 3]);
  });
});
