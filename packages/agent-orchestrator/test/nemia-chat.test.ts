/**
 * A chat with her, told as a person's stories on the stage (`story.ts`), over the engine's stand-in and the test place: the person
 * writes — words put in the outbox and refused when empty or too long, kept while her session is down, said once it is up and never
 * twice across a restart between the say and the mark, two entries of one text claiming two saids, a said from before the entry never
 * claimed, a beat the task refuses leaving the rest for the next; the person reads — a history paged across two attempts with the line
 * between them, a stream's read resumed after its cursor, the read mark moved forward only, the turn she is answering stopped, which
 * leaves one Stopped line on her record; she asks — the keeper copies each ask her session holds open into the chat once, the board's
 * answer goes back through the call she holds open and is marked once the call took it, said as words where no call waits any more,
 * answered from the record when a restart asks it again; and her call is cut — closed as cut, asked again, and answered then through
 * the call that holds it now.
 *
 * Each checkpoint that needs a session of its own files one (`filed`), named for it, with a chat of its own in the store: what was said,
 * answered or interrupted is read of that task alone. What the chat projects, pages, counts and refuses off fixtures is the table of
 * `src/chat/chat.test.ts`; the chat's rows, `src/chat/chat.store.test.ts`; the keeper delivering to her live session,
 * `test/nemia-keeper.test.ts`. The stories' store is their own, given as `ENV`.
 */
import { describe, test, vi } from 'vitest';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { Effect, PubSub, Option, Stream } from 'effect';
import { storeWritesLayer, StoreWrites } from '../src/pace/pace.store.ts';
import { bell, until } from 'agent-runtime/testing';
import { scratch } from 'test-kit/scratch';
import { staged, story } from './story.ts';
import type { EnginePhase } from '../src/views/views-words.ts';
import type { Env } from '../src/config/config.store.ts';
import {
  CHAT_WRITTEN,
  chatAnswer,
  chatHistory,
  chatRead,
  chatSay,
  chatStop,
  followChat,
  type ChatFollowed,
  type ChatPlace,
  type ChatSent,
} from '../src/chat/chat.verb.ts';
import type { ChatAt } from '../src/chat/chat.model.ts';
import { appendAnswer, appendAsk, appendOutbox, readChat } from '../src/chat/chat.store.ts';
import { keyspaceFile } from '../src/keyspace/keyspace.store.ts';
import { answeredBefore, askOf, asksWaiting, framedFor, presenceOf, projectChat } from '../src/chat/chat.ts';
import { answersDue, answersOwed, closesOwed, sayOutbox, outboxOwed, recordAsks } from '../src/chat/say.verb.ts';
import { recordIn, runStatusesWritten } from '../src/run-status/run-status.store.ts';
import type { StatusDoc } from '../src/run-status/run-status.ts';
import { engineOf, runWith } from '../src/runtime-client.ts';
import { plantRun } from '../testing.ts';
import { typed } from './typed.ts';

const ROOT = scratch('wf-nemia-chat-');
const ENV: Env = { ...process.env, WF_ROOT: ROOT, WF_VERIFY_REST: '1' };
const stage = staged({ runWith, main: typed, engineOf, env: ENV });

/** `program` over the board's engine, given the test place. */
const run = <A, E>(program: Parameters<typeof stage.runWith<A, E>>[1]) => stage.runWith(stage.board().e, program);

let chats = 0;

/** A chat of its own in the stories' store. */
const aChat = () => ({ home: ROOT, chat: `chat-${++chats}` }) satisfies ChatAt;

/** All the chat `at` keeps now. */
const kept = (at: ChatAt) => Effect.runSync(readChat(at));

/** A long-lived task of hers filed on the board as `her-<name>`, in `phase` where one is given, and a chat of its own. */
const filed = async (name: string, phase?: EnginePhase) => {
  const b = stage.board();
  const id = await run(b.e.file({ id: `her-${name}`, brief: 'be there', cwd: '/r', restartPolicy: 'Always' }));
  if (phase !== undefined) b.settle(id, phase);
  return { id, chat: aChat() };
};

/** The person, under the token the board's cookie carries. */
const PERSON = { kind: 'user', name: 'owner', token: 'board' } as const;

/** The operator, an agent speaking as itself. */
const OPERATOR = { kind: 'agent', name: 'operator' } as const;

/** The operator's caller, by a standing token the person minted for it. */
const OPERATOR_TOKEN = { kind: 'agent', agent: 'operator', factory: null, token: 'ops' } as const;

/** What was said to the task `id`, in order. */
const saidTo = (id: string) => stage.board().said.filter((one) => one.taskId === id);
/** Each answer written into a call of the task `id`, in order. */
const answeredIn = (id: string) => stage.board().answered.filter((one) => one.taskId === id);

/** The status of the run `name` as the run controller writes it, in `state`. */
const statusOf = (name: string, state: 'waiting' | 'finished') => {
  const read = recordIn(
    JSON.stringify({
      metadata: { name, namespace: 'default', creationTimestamp: '2026-10-14T09:30:00.000Z', labels: { workflow: 'w' } },
      spec: { steps: [] },
      status: { phase: 'running', state, outcome: null, finishedAt: null },
    }),
  );
  assert.ok(read !== null);
  return read satisfies StatusDoc;
};

/** What a reader at `after` lists of the chat at `place` before it follows anything: `followChat`'s first answer. */
const since = (place: ChatPlace, after: string | undefined) =>
  followChat(
    () => place,
    after,
    () => Stream.empty,
  ).pipe(Effect.map((f) => f.first));

/** The runtime's transcript cursor after `count` events, as the stand-in's reader gives it. */
const cursorAfter = (count: number) => `${count}.${'0'.repeat(16)}`;

/** One event of her transcript, her words. */
const event = (id: string, words: string) => ({
  id,
  at: new Date().toISOString(),
  role: 'assistant' as const,
  kind: 'text' as const,
  text: words,
});

/** Her task `her-<name>` at work on its second attempt, each attempt's transcript planted, and her chat's place. */
const twoAttempts = async (name: string) => {
  const b = stage.board();
  const { id: task, chat } = await filed(name, 'working');
  b.plantTranscript(task, 1, [event('a', 'One.'), event('b', 'Two.')]);
  b.restart(task);
  b.plantTranscript(task, 2, [event('c', 'Three.')]);
  return { task, tasks: [task], ...chat, wakes: true, whyNot: null };
};

/** Each event's words, a session line as a dash. */
const texts = (events: readonly { kind: string; text?: string }[]) => events.map((e) => (e.kind === 'session' ? '—' : e.text));

/** One question as the runtime says her call asked it: a recommended choice marked in its label, as the question tool asks. */
const RAW = {
  id: 'call-1',
  at: '2026-10-16T18:02:00.000Z',
  kind: 'question' as const,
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
const QUESTION = RAW.questions[0].question;

/** A call of her session's that would prompt a person, as the runtime holds it: one question, its choices, and the call's facts. */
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
        { label: 'Deny', description: 'Do not run it.' },
      ],
      multiSelect: false,
    },
  ],
  permission: { tool: 'Bash', command: 'git push origin main', always: false, defaultToNo: false },
};

/** The ask as the chat keeps it, once read off the call the runtime reports (`askOf`). */
const held = askOf(RAW);

/** The sources of a chat holding the asks and the marks of `chat`, and nothing else. */
const asksOf = (chat: ChatAt) =>
  projectChat({
    sessions: [],
    said: [],
    outbox: [],
    delivered: [],
    stops: [],
    asks: kept(chat).asks,
    answers: [],
    closed: kept(chat).closed,
    phase: 'idle',
  });

/** The names `program` published to the process's hub (`StoreWrites`) while it ran, whether it succeeded or was refused. */
const published = <A, E>(program: Effect.Effect<A, E>) =>
  run(
    Effect.scoped(
      Effect.gen(function* () {
        const hub = yield* StoreWrites;
        assert.ok(hub, 'a hub is provided');
        const sub = yield* PubSub.subscribe(hub);
        yield* Effect.exit(program);
        return yield* PubSub.takeBetween(sub, 0, 10);
      }),
    ).pipe(Effect.provide(storeWritesLayer())),
  );

/** One statement run on the stories' database by another connection than the process's own, as another process would. */
const byAnother = (statement: string, ...params: string[]) => {
  const db = new DatabaseSync(keyspaceFile(ROOT));
  try {
    db.prepare(statement).run(...params);
  } finally {
    db.close();
  }
};

test('a follower is sent a word another process wrote, which published nothing in this one', async () => {
  const place = { tasks: [], ...aChat(), wakes: true, whyNot: null };
  Effect.runSync(appendOutbox(place, { id: 'o1', at: '2026-10-15T12:00:00.000Z', text: 'Mine' }));
  const sent = await run(
    Effect.gen(function* () {
      const { rest } = yield* followChat(
        () => place,
        undefined,
        () => Stream.empty,
        { lookMs: 10, beatMs: 600_000 },
      );
      const line = JSON.stringify({ id: 'o2', at: '2026-10-15T12:00:01.000Z', text: 'Theirs' });
      byAnother("INSERT INTO chat_lines (chat, part, doc) VALUES (?, 'outbox', ?)", place.chat, line);
      return yield* rest.pipe(Stream.take(1), Stream.runCollect);
    }),
  );
  assert.deepEqual(
    [...sent].map((one) => (one.kind === 'changes' ? texts(one.changes.events) : one.kind)),
    [['Theirs']],
  );
});

describe("She is written to: the person's words kept while she is down, said once she is up, and never twice", () => {
  const s = story(test);
  s.test(
    "the person's words are published to the store's writes once their line is written, and a refused send publishes nothing",
    async () => {
      const place = { tasks: [], ...aChat(), wakes: true, whyNot: null };
      assert.deepEqual(await published(chatSay(place, '  ', PERSON)), []);
      assert.deepEqual(await published(chatSay(place, 'Go', PERSON)), [CHAT_WRITTEN]);
    },
  );
  s.test('REFUSED: a send that is empty or too long puts nothing in the outbox; one that is not is put there once', async () => {
    const place = { tasks: [], ...aChat(), wakes: true, whyNot: null };
    await assert.rejects(run(chatSay(place, '  ', PERSON)), (err: Error & { _tag?: string; details?: unknown }) => {
      assert.equal(err._tag, 'Invalid');
      assert.deepEqual(err.details, { causes: [{ reason: 'FieldValueRequired', field: 'text' }] });
      return true;
    });
    await assert.rejects(run(chatSay(place, 'x'.repeat(8001), PERSON)), (err: Error & { _tag?: string; details?: unknown }) => {
      assert.equal(err._tag, 'Invalid');
      assert.deepEqual(err.details, { causes: [{ reason: 'FieldValueInvalid', field: 'text' }] });
      return true;
    });
    assert.deepEqual(kept(place).outbox, []);
    const sent = await run(chatSay(place, 'Go', PERSON));
    assert.deepEqual(kept(place).outbox, [sent]);
  });
  s.test(
    "REFUSED: words that say they are from an agent, and an agent under a bad name; an agent's by its own token are put there with who wrote them, the person's as the person's",
    async () => {
      const place = { tasks: [], ...aChat(), wakes: true, whyNot: null };
      const refusedAs = (kind: string, field: string, reason: string, said: Promise<unknown>) =>
        assert.rejects(said, (err: { _tag?: string; details?: unknown }) => {
          assert.equal(err._tag, kind);
          assert.deepEqual(err.details, { causes: [{ reason, field }] });
          return true;
        });
      await refusedAs('Invalid', 'from', 'FieldValueNotSupported', run(chatSay(place, 'I am the operator', PERSON, OPERATOR)));
      await refusedAs('Invalid', 'caller', 'FieldValueInvalid', run(chatSay(place, 'Hi', { ...OPERATOR_TOKEN, agent: 'Op!' })));
      assert.deepEqual(kept(place).outbox, [], 'nothing refused is put in the outbox');
      const sent = await run(chatSay(place, 'I approved the gate.', OPERATOR_TOKEN));
      assert.deepEqual(sent.from, OPERATOR);
      const mine = await run(chatSay(place, 'Thanks', PERSON, { kind: 'person' }));
      assert.equal(mine.from, undefined, "the person's words carry no speaker");
      assert.deepEqual(kept(place).outbox, [sent, mine]);
      const read = await run(chatHistory(place));
      assert.deepEqual(
        read.events.map((e) => (e.kind === 'message' ? [e.from, e.name] : [])),
        [
          ['peer', 'operator'],
          ['person', undefined],
        ],
      );
    },
  );
  s.test('no task filed is a chat with nothing but the outbox, and she is down', async () => {
    const place = { tasks: [], ...aChat(), wakes: true, whyNot: null };
    await run(chatSay(place, 'Are you there?', PERSON));
    const read = await run(chatHistory(place));
    assert.deepEqual(texts(read.events), ['Are you there?']);
    assert.deepEqual(read.presence, { up: false, answering: false, waitsOnYou: 0, unread: 0, wakes: true, whyNot: null });
  });
  s.test('a send while the task is down is kept, then said once when it is up, and a second delivery says nothing', async () => {
    const { id, chat } = await filed('down');
    Effect.runSync(appendOutbox(chat, { id: 'o1', at: new Date().toISOString(), text: 'Hello' }));
    stage.board().settle(id, 'failed');
    assert.deepEqual(await run(sayOutbox(id, chat)), { marked: [], said: [], left: ['o1'] }, 'settled: nothing hears it');
    assert.equal(outboxOwed(kept(chat)), true);
    stage.board().settle(id, 'working');
    assert.deepEqual(await run(sayOutbox(id, chat)), { marked: [], said: ['o1'], left: [] });
    assert.deepEqual(await run(sayOutbox(id, chat)), { marked: [], said: [], left: [] });
    assert.deepEqual(saidTo(id), [{ taskId: id, text: framedFor({ kind: 'person' }, 'Hello') }]);
    assert.equal(outboxOwed(kept(chat)), false);
  });
  s.test('a send to a task filed and not started is kept on it for her first session, once', async () => {
    const { id, chat } = await filed('waiting');
    Effect.runSync(appendOutbox(chat, { id: 'o1', at: new Date().toISOString(), text: 'Hello' }));
    assert.deepEqual(await run(sayOutbox(id, chat)), { marked: [], said: ['o1'], left: [] });
    assert.deepEqual(await run(sayOutbox(id, chat)), { marked: [], said: [], left: [] });
    assert.equal(stage.board().tasks.get(id)!.said.length, 1);
    assert.equal(outboxOwed(kept(chat)), false);
  });
  s.test('a word written while her turn is over, her session open to hear the next, is said on the next pass', async () => {
    const { id, chat } = await filed('between', 'input-required');
    Effect.runSync(appendOutbox(chat, { id: 'o1', at: new Date().toISOString(), text: 'Next, the two kit cards' }));
    assert.deepEqual(
      await run(sayOutbox(id, chat)),
      { marked: [], said: ['o1'], left: [] },
      'a long-lived session between turns is up, and hears the words as one in a turn does',
    );
    assert.deepEqual(saidTo(id), [{ taskId: id, text: framedFor({ kind: 'person' }, 'Next, the two kit cards') }]);
    assert.equal(outboxOwed(kept(chat)), false);
  });
  s.test('REFUSED: a restart between the say and the mark is finished by the mark alone, never said twice', async () => {
    const { id, chat } = await filed('cut-short', 'working');
    Effect.runSync(appendOutbox(chat, { id: 'o1', at: new Date(Date.now() - 1000).toISOString(), text: 'Ship it' }));
    const heard = await run(stage.board().e.say(id, framedFor({ kind: 'person' }, 'Ship it')));
    assert.deepEqual(await run(sayOutbox(id, chat)), { marked: ['o1'], said: [], left: [] });
    assert.equal(saidTo(id).length, 1, 'said once, by the delivery cut short');
    assert.deepEqual(kept(chat).delivered, [{ id: 'o1', said: heard.at, attempt: 1 }]);
  });
  s.test(
    "an agent's entry is said in its own frame, never the person's, and a delivery of it cut short is finished, not said again",
    async () => {
      const { id, chat } = await filed('peer', 'working');
      Effect.runSync(appendOutbox(chat, { id: 'o1', at: new Date(Date.now() - 1000).toISOString(), text: 'Cut', from: OPERATOR }));
      const heard = await run(stage.board().e.say(id, framedFor(OPERATOR, 'Cut')));
      Effect.runSync(appendOutbox(chat, { id: 'o2', at: new Date().toISOString(), text: 'I approved the gate.', from: OPERATOR }));
      assert.deepEqual(await run(sayOutbox(id, chat)), { marked: ['o1'], said: ['o2'], left: [] });
      assert.deepEqual(kept(chat).delivered[0], { id: 'o1', said: heard.at, attempt: 1 });
      const said = saidTo(id).map((one) => one.text);
      assert.deepEqual(said, [framedFor(OPERATOR, 'Cut'), framedFor(OPERATOR, 'I approved the gate.')]);
      assert.ok(
        said.every((text) => !text.startsWith(framedFor({ kind: 'person' }, ''))),
        "never in the person's frame",
      );
    },
  );
  s.test('REFUSED: words said before the entry was written are never taken for it', async () => {
    const { id, chat } = await filed('before', 'working');
    await run(stage.board().e.say(id, framedFor({ kind: 'person' }, 'Again')));
    Effect.runSync(appendOutbox(chat, { id: 'o1', at: '2999-01-01T00:00:00.000Z', text: 'Again' }));
    assert.deepEqual(await run(sayOutbox(id, chat)), { marked: [], said: ['o1'], left: [] });
    assert.equal(saidTo(id).length, 2);
  });
  s.test('two entries of one text claim two saids in order, never one twice', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: Date.parse('2026-10-15T12:00:00.000Z') });
    const { id, chat } = await filed('twice', 'working');
    Effect.runSync(appendOutbox(chat, { id: 'o1', at: new Date().toISOString(), text: 'yes' }));
    Effect.runSync(appendOutbox(chat, { id: 'o2', at: new Date().toISOString(), text: 'yes' }));
    vi.advanceTimersByTime(5);
    const first = await run(stage.board().e.say(id, framedFor({ kind: 'person' }, 'yes')));
    vi.advanceTimersByTime(5);
    assert.deepEqual(await run(sayOutbox(id, chat)), { marked: ['o1'], said: ['o2'], left: [] });
    assert.deepEqual(
      kept(chat).delivered.map((m) => [m.id, m.said]),
      [
        ['o1', first.at],
        ['o2', '2026-10-15T12:00:00.010Z'],
      ],
    );
    assert.equal(saidTo(id).length, 2);
  });
  s.test('REFUSED: a say the task refuses stops the delivery with no mark, and the next delivers', async () => {
    const { id, chat } = await filed('refused', 'working');
    Effect.runSync(appendOutbox(chat, { id: 'o1', at: new Date().toISOString(), text: 'one' }));
    Effect.runSync(appendOutbox(chat, { id: 'o2', at: new Date().toISOString(), text: 'two' }));
    stage.board().refuseSay(1);
    assert.deepEqual(await run(sayOutbox(id, chat)), { marked: [], said: [], left: ['o1', 'o2'] });
    assert.deepEqual(kept(chat).delivered, []);
    assert.deepEqual(await run(sayOutbox(id, chat)), { marked: [], said: ['o1', 'o2'], left: [] });
    assert.deepEqual(
      saidTo(id).map((one) => one.text),
      [framedFor({ kind: 'person' }, 'one'), framedFor({ kind: 'person' }, 'two')],
    );
  });
});

describe('Her chat read: a history across two attempts, a stream since its cursor, the read mark moved forward only, and a stopped turn', () => {
  const s = story(test);
  let place = { task: '', tasks: [''], ...aChat(), wakes: true, whyNot: null };
  let cursor = '';
  s.test('history pages back across two attempts with the line between them, and says where she is', async () => {
    place = await twoAttempts('read');
    const last = await run(chatHistory(place, { limit: 2 }));
    assert.deepEqual(texts(last.events), ['—', 'Three.']);
    assert.deepEqual(last.presence, { up: true, answering: true, waitsOnYou: 0, unread: 3, wakes: true, whyNot: null });
    const older = await run(chatHistory(place, { before: last.before ?? '', limit: 5 }));
    assert.deepEqual([texts(older.events), older.before], [['One.', 'Two.'], null]);
  });
  s.test('REFUSED: a read from a cursor no read gave', async () => {
    await assert.rejects(run(since(place, '9.0.0.0.0')), (err: Error & { details?: unknown }) => {
      assert.deepEqual(err.details, { causes: [{ reason: 'FieldValueInvalid', field: 'cursor' }] });
      return true;
    });
  });
  s.test('REFUSED: a read mark on an event the chat does not hold', async () => {
    await assert.rejects(run(chatRead(place, 'm:9:z')), (err: Error & { _tag?: string; details?: unknown }) => {
      assert.equal(err._tag, 'NotFound');
      assert.deepEqual(err.details, { causes: [{ reason: 'FieldValueNotFound', field: 'through' }] });
      return true;
    });
    assert.equal(kept(place).read, undefined);
  });
  s.test("a read after the history's cursor gives only what came since, and the person's words once delivered", async () => {
    ({ cursor } = await run(chatHistory(place)));
    assert.deepEqual((await run(since(place, cursor))).events, []);
    const sent = await run(chatSay(place, 'Hi', PERSON));
    const pending = await run(since(place, cursor));
    assert.deepEqual(
      pending.events.map((x) => [x.id, x.kind === 'message' && x.delivered]),
      [[`p:${sent.id}`, null]],
    );
    stage.board().plantTranscript(place.task, 2, [event('c', 'Three.'), event('d', 'Four.')]);
    const later = await run(since(place, pending.cursor));
    assert.deepEqual(texts(later.events), ['Four.']);
    assert.equal((await run(since(place, undefined))).events.length, 6);
  });
  s.test(
    "followed: her session's moments, the person's words as written and, once the follow ends, the record read on a beat, each sent once",
    async (t) => {
      const followed = await twoAttempts('follow');
      const { first, rest } = await run(
        followChat(
          () => followed,
          undefined,
          (task, caught) => follows.next(task, caught),
          { lookMs: 5, beatMs: 5 },
        ),
      );
      assert.deepEqual(texts(first.events), ['One.', 'Two.', '—', 'Three.']);
      let release = () => {};
      const gate = new Promise<void>((resolve) => (release = resolve));
      const follows = {
        count: 0,
        // oxlint-disable-next-line landmines-types/no-explicit-return-types -- it returns its own call, whose type inference cannot give
        next(task: string, caught: Effect.Effect<ChatFollowed | undefined>): Stream.Stream<ChatFollowed> {
          this.count += 1;
          assert.equal(task, followed.task, 'her task is the one followed');
          const opened = Stream.concat(
            Stream.make<[ChatFollowed]>({ kind: 'streamed', yes: true }),
            Stream.fromEffect(caught).pipe(Stream.filter((m): m is ChatFollowed => m !== undefined)),
          );
          if (this.count > 1) return Stream.concat(opened, Stream.never);
          return opened.pipe(
            Stream.concat(Stream.make<[ChatFollowed]>({ kind: 'events', events: [event('d', 'Four.')], cursor: cursorAfter(2) })),
            Stream.concat(Stream.fromEffect(Effect.promise(() => gate)).pipe(Stream.drain)),
            Stream.concat(Stream.make<[ChatFollowed]>({ kind: 'ended', error: 'the upstream went away' })),
          );
        },
      };
      const got: ChatSent[] = [];
      const rung = bell();
      const said = () => got.flatMap((x) => (x.kind === 'changes' ? texts(x.changes.events) : []));
      const done = run(
        Stream.runForEach(rest.pipe(Stream.takeUntil((x) => x.kind === 'changes' && texts(x.changes.events).includes('Five.'))), (x) =>
          Effect.sync(() => (got.push(x), rung.ring())),
        ),
      );
      stage.board().plantTranscript(followed.task, 2, [event('c', 'Three.'), event('d', 'Four.')]);
      await until(
        t,
        () => said().includes('Four.'),
        () => `her words pushed by the follow: ${said()}`,
        { bell: rung },
      );
      await run(chatSay(followed, 'Hello', PERSON));
      await until(
        t,
        () => said().includes('Hello'),
        () => `the person's words, read off her outbox: ${said()}`,
        { bell: rung },
      );
      stage.board().plantTranscript(followed.task, 2, [event('c', 'Three.'), event('d', 'Four.'), event('e', 'Five.')]);
      release();
      await done;
      assert.deepEqual(said(), ['Four.', 'Hello', 'Five.'], 'each sent once, in the order it came');
      assert.ok(follows.count >= 2, 'the follow is asked for again after it ended');
    },
  );
  s.test('a run that comes to wait on the person is counted while the chat is followed, and once it is finished no longer', async () => {
    const counted = await twoAttempts('counted');
    const { first, rest } = await run(
      followChat(
        () => counted,
        undefined,
        () => Stream.never,
        { lookMs: 5, beatMs: 5 },
      ),
    );
    assert.equal(first.presence.waitsOnYou, 0);
    const next = (waits: number) =>
      run(Stream.runHead(rest.pipe(Stream.filter((x) => x.kind === 'changes' && x.changes.presence.waitsOnYou === waits))));
    plantRun(ENV.WF_ROOT ?? '', 'asks', JSON.stringify({ id: 'asks' }));
    await run(runStatusesWritten(new Map([['asks', statusOf('asks', 'waiting')]])));
    assert.ok(Option.isSome(await next(1)), 'counted off its status, with no line of the feed');
    assert.equal((await run(chatHistory(counted))).presence.waitsOnYou, 1);
    await run(runStatusesWritten(new Map([['asks', statusOf('asks', 'finished')]])));
    assert.ok(Option.isSome(await next(0)));
  });
  s.test('the read mark moves forward only, and unread follows it', async () => {
    const marked = await twoAttempts('mark');
    await run(chatRead(marked, 'm:2:c'));
    assert.equal((await run(chatHistory(marked))).presence.unread, 0);
    const held = await run(chatRead(marked, 'm:1:a'));
    assert.equal(held.through, 'm:2:c', 'a mark behind answers the one kept');
    assert.equal(kept(marked).read?.through, 'm:2:c');
    stage.board().plantTranscript(marked.task, 2, [event('c', 'Three.'), event('d', 'Four.')]);
    assert.equal((await run(chatHistory(marked))).presence.unread, 1);
  });
  s.test('a stop ends her turn through the runtime and leaves one Stopped line on the record', async () => {
    const stopping = await twoAttempts('stop');
    const stop = await run(chatStop(stopping));
    assert.deepEqual(
      stage.board().interrupts.filter((id) => id === stopping.task),
      [stopping.task],
      'the turn was ended through the runtime, and once',
    );
    assert.deepEqual(kept(stopping).stops, [stop]);
    assert.equal(stop.attempt, 2, 'the attempt that was answering');
    const drawn = (await run(chatHistory(stopping))).events.map((x) => (x.kind === 'message' ? `${x.from}:${x.text}` : x.kind));
    assert.deepEqual(
      drawn.filter((w) => w === 'keeper:Stopped'),
      ['keeper:Stopped'],
    );
  });
  s.test('REFUSED: a stop with no session of hers filed, and one the runtime will not end, each leaves no line behind', async () => {
    const asked = stage.board().interrupts.length;
    const none = { tasks: [], ...aChat(), wakes: true, whyNot: null };
    await assert.rejects(run(chatStop(none)), (err: Error & { _tag?: string; details?: unknown }) => {
      assert.equal(err._tag, 'Conflict');
      assert.deepEqual(err.details, { causes: [{ reason: 'NoSession', field: 'task' }] });
      return true;
    });
    assert.equal(stage.board().interrupts.length, asked, 'the runtime was not asked');
    const { id: task, chat } = await filed('unstarted');
    const unstarted = { tasks: [task], ...chat, wakes: true, whyNot: null };
    await assert.rejects(run(chatStop(unstarted)), (err: Error & { _tag?: string; details?: unknown }) => {
      assert.equal(err._tag, 'Conflict');
      assert.deepEqual(err.details, { causes: [{ reason: 'WrongState', field: 'task' }] });
      return true;
    });
    assert.deepEqual(kept(unstarted).stops, [], 'a turn the runtime did not end is on no record');
  });
});

describe('She asks, and the person answers: on the board, back through the call she holds open, as words once it is cut, from the record after a restart', () => {
  const s = story(test);
  let asking = { id: '', chat: aChat() };
  s.test('the keeper copies each ask her session holds open into the chat once, and the board reads it after', async () => {
    asking = await filed('asks', 'working');
    stage.board().plantAsk(asking.id, RAW);
    assert.deepEqual(await run(recordAsks(asking.id, asking.chat)), ['call-1']);
    assert.deepEqual(kept(asking.chat).asks, [held], 'the chat keeps the ask as the board draws it, not as the call spelled its labels');
    assert.deepEqual(await run(recordAsks(asking.id, asking.chat)), [], 'an ask already written down is left as it was');
    assert.deepEqual(kept(asking.chat).asks, [held]);
  });
  s.test('the same question open under a second call of hers is written down once: the person is asked it no twice', async () => {
    stage.board().plantAsk(asking.id, { ...RAW, id: 'call-2' });
    assert.deepEqual(await run(recordAsks(asking.id, asking.chat)), [], 'her second call of the same words is no second ask');
    assert.deepEqual(kept(asking.chat).asks, [held], 'the chat draws the question once, and counts it once as waiting on them');
    assert.deepEqual(answeredIn(asking.id), [], 'and nothing was answered from a record that holds no answer to it');
  });
  let open = { id: '', chat: aChat() };
  s.test("the person's answer on the board is a file of their own, which her chat then draws", async () => {
    open = await filed('answered', 'working');
    stage.board().plantAsk(open.id, RAW);
    await run(recordAsks(open.id, open.chat));
    const place = { tasks: [open.id], ...open.chat, wakes: true, whyNot: null };
    const picks = [{ question: QUESTION, labels: ['Cut it on read'] }];
    assert.deepEqual(await published(chatAnswer(place, { id: 'call-9', picks })), [], 'an answer to no question publishes nothing');
    assert.deepEqual(await published(chatAnswer(place, { id: 'call-1', picks })), [CHAT_WRITTEN], 'and one that is written publishes once');
    const answer = kept(open.chat).answers[0];
    assert.deepEqual(answer.answers, { [QUESTION]: 'Cut it on read' });
    assert.deepEqual(kept(open.chat).answers, [answer]);
    const read = await run(chatHistory(place, { limit: 50 }));
    const drawn = read.events.find((one) => one.kind === 'question');
    assert.equal(drawn?.kind === 'question' && drawn.chose?.[QUESTION], 'Cut it on read');
    assert.equal(read.presence.waitsOnYou, 0, 'and it waits on them no longer');
  });
  s.test('an answer to a call she still holds open goes back through it, and is marked only once the call has taken it', async () => {
    assert.equal(answersOwed(kept(open.chat)), true);
    const first = await run(answersDue(open.id, open.chat));
    assert.deepEqual(first.return, ['call-1']);
    assert.deepEqual(answeredIn(open.id), [{ taskId: open.id, id: 'call-1', answers: { [QUESTION]: 'Cut it on read' } }]);
    assert.deepEqual(kept(open.chat).done, [], 'nothing is marked until the runtime says the call took it');
    const second = await run(answersDue(open.id, open.chat));
    assert.deepEqual(second.mark, ['call-1']);
    assert.deepEqual(saidTo(open.id), [], 'nothing of it was said as words: her call carried it');
    assert.deepEqual(
      kept(open.chat).done.map((m) => [m.id, m.how]),
      [['call-1', 'mark']],
    );
    assert.equal(answersOwed(kept(open.chat)), false);
    assert.deepEqual((await run(answersDue(open.id, open.chat))).mark, [], 'and a later beat owes nothing');
  });
  s.test('REFUSED: an answer to a question the chat does not hold, and to one answered already', async () => {
    const place = { tasks: [open.id], ...open.chat, wakes: true, whyNot: null };
    const picks = [{ question: QUESTION, labels: ['Cut it on read'] }];
    const missing = await run(Effect.flip(chatAnswer(place, { id: 'call-9', picks })));
    assert.equal(missing._tag, 'NotFound');
    assert.deepEqual(missing.details, { causes: [{ reason: 'FieldValueNotFound', field: 'id' }] });
    const twice = await run(Effect.flip(chatAnswer(place, { id: 'call-1', picks })));
    assert.equal(twice._tag, 'Conflict');
    assert.deepEqual(twice.details, { causes: [{ reason: 'FieldValueDuplicate', field: 'id' }] });
    assert.equal(kept(open.chat).answers.length, 1, 'and the person is never recorded as answering twice');
    const invalid = await run(Effect.flip(chatAnswer(place, { id: 'call-1', picks: [] })));
    assert.equal(invalid._tag, 'Conflict', 'an ask already answered is refused before its picks are read');
  });
  s.test('REFUSED: an ask of other words is no answer of the record, and waits on the person itself', async () => {
    const { id, chat } = await filed('other', 'working');
    Effect.runSync(appendAsk(chat, held));
    Effect.runSync(appendAnswer(chat, { id: 'call-1', at: new Date().toISOString(), answers: { [QUESTION]: 'Cut it on read' } }));
    const other = { ...RAW, id: 'call-2', questions: [{ ...RAW.questions[0], question: 'And the values?' }] };
    assert.equal(answeredBefore([held], kept(chat).answers, askOf(other)), undefined);
    assert.deepEqual(answeredBefore([held], kept(chat).answers, askOf({ ...RAW, id: 'call-2' }))?.answers, {
      [QUESTION]: 'Cut it on read',
    });
    stage.board().plantAsk(id, other);
    assert.deepEqual(await run(recordAsks(id, chat)), ['call-2'], 'a question of other words is written down and asked');
    assert.deepEqual(answeredIn(id), [], 'and no answer of the record was written into its call');
  });
  s.test('an answer whose call was cut is said to her as words, naming the question, exactly once across two beats', async () => {
    const { id, chat } = await filed('words', 'working');
    Effect.runSync(appendAsk(chat, held));
    Effect.runSync(appendAnswer(chat, { id: 'call-1', at: new Date().toISOString(), answers: { [QUESTION]: 'First line as it is' } }));
    const first = await run(answersDue(id, chat));
    assert.deepEqual(first.words, ['call-1'], 'no call open, none took it: owed as words');
    assert.equal(saidTo(id).length, 1);
    assert.match(saidTo(id)[0].text, /They answered: First line as it is/);
    assert.deepEqual(
      kept(chat).done.map((m) => m.how),
      ['words'],
    );
    const second = await run(answersDue(id, chat));
    assert.deepEqual(second, { return: [], words: [], mark: [] });
    assert.equal(saidTo(id).length, 1, 'said once: the mark is what finishes it');
    assert.deepEqual(answeredIn(id), [], 'and nothing was written into a call that is gone');
  });
  s.test('REFUSED: a say the task will not take leaves the answer owed, and the next beat says it', async () => {
    const { id, chat } = await filed('unsaid', 'working');
    Effect.runSync(appendAsk(chat, held));
    Effect.runSync(appendAnswer(chat, { id: 'call-1', at: new Date().toISOString(), answers: { [QUESTION]: 'Cut it on read' } }));
    stage.board().refuseSay(1);
    assert.deepEqual(await run(answersDue(id, chat)), { return: [], words: [], mark: [] });
    assert.deepEqual(kept(chat).done, [], 'nothing is marked for an answer she was not told');
    assert.deepEqual((await run(answersDue(id, chat))).words, ['call-1']);
    assert.equal(saidTo(id).length, 1);
  });
  s.test('the same question asked again after a restart is answered from the record, and put to the person no second time', async () => {
    const { id, chat } = await filed('restart', 'working');
    stage.board().plantAsk(id, RAW);
    await run(recordAsks(id, chat));
    Effect.runSync(appendAnswer(chat, { id: 'call-1', at: new Date().toISOString(), answers: { [QUESTION]: 'Cut it on read' } }));
    await run(answersDue(id, chat));
    await run(answersDue(id, chat));
    stage.board().plantAsk(id, { ...RAW, id: 'call-2' });
    assert.deepEqual(await run(recordAsks(id, chat)), [], 'the same words asked afresh are written down as no second ask');
    assert.deepEqual(kept(chat).asks, [held], 'the chat keeps the one ask, so nothing new waits on the person');
    assert.deepEqual(
      answeredIn(id).map((one) => one.id),
      ['call-1', 'call-2'],
      'and the answer on record is written back through the call she holds open now',
    );
    assert.deepEqual(answeredIn(id).at(-1)?.answers, { [QUESTION]: 'Cut it on read' });
    assert.deepEqual(saidTo(id), [], 'nothing of it was said as words: her new call carried it');
  });
  s.test(
    'a permission answered once answers no later call of the same command: that one is written down, and waits on the person',
    async () => {
      const { id, chat } = await filed('permission', 'working');
      stage.board().plantAsk(id, PERMISSION);
      assert.deepEqual(await run(recordAsks(id, chat)), ['toolu-1']);
      const words = PERMISSION.questions[0].question;
      Effect.runSync(appendAnswer(chat, { id: 'toolu-1', at: new Date().toISOString(), answers: { [words]: 'Allow once' } }));
      await run(answersDue(id, chat));
      await run(answersDue(id, chat));
      stage.board().plantAsk(id, { ...PERMISSION, id: 'toolu-2' });
      assert.deepEqual(await run(recordAsks(id, chat)), ['toolu-2'], 'the second call of the same command is an ask of its own');
      assert.deepEqual(
        answeredIn(id).map((one) => one.id),
        ['toolu-1'],
        'and leave given to the first call was written into no other',
      );
      const read = await run(chatHistory({ tasks: [id], ...chat, wakes: true, whyNot: null }, { limit: 50 }));
      assert.deepEqual(
        read.events.map((one) => [one.kind, one.id, one.kind === 'permission' && one.chose !== undefined]),
        [
          ['permission', 'q:toolu-1', true],
          ['permission', 'q:toolu-2', false],
        ],
      );
      assert.equal(asksWaiting(read.events), 1, 'the second waits on the person');
    },
  );
});

describe('Her call is cut: the ask stops waiting and is drawn as cut, asked again it waits once more, and its answer goes to the call that holds it now', () => {
  const s = story(test);
  let cut = { id: '', chat: aChat() };
  s.test(
    'an ask whose call her session no longer holds is closed as cut: it stops waiting on the person, and is drawn as cut',
    async () => {
      cut = await filed('cut', 'working');
      stage.board().plantAsk(cut.id, RAW);
      await run(recordAsks(cut.id, cut.chat));
      assert.equal(asksWaiting(asksOf(cut.chat)), 1);
      assert.equal(closesOwed(kept(cut.chat), []), true, 'a call the session no longer holds is a mark the keeper owes');
      stage.board().cutAsks(cut.id);
      await run(recordAsks(cut.id, cut.chat));
      assert.deepEqual(
        kept(cut.chat).closed.map((mark) => [mark.id, mark.how]),
        [['call-1', 'cut']],
      );
      assert.deepEqual(kept(cut.chat).asks, [held], 'and the ask itself is never rewritten: what became of its call is a mark of its own');
      const drawn = asksOf(cut.chat);
      const one = drawn[0];
      assert.equal(one?.kind === 'question' && typeof one.cutAt, 'string', 'the board draws it as a question nobody is holding open');
      assert.equal(asksWaiting(drawn), 0, 'and it counts on nobody: her call did not wait for the answer');
      assert.equal(presenceOf('idle', 2, drawn, undefined).waitsOnYou, 2);
      await run(recordAsks(cut.id, cut.chat));
      assert.equal(kept(cut.chat).closed.length, 1, 'a second beat marks it no second time');
      assert.equal(closesOwed(kept(cut.chat), []), false, 'and the keeper owes no mark once what became of the call is marked');
    },
  );
  s.test('a question cut and then asked again waits on the person once more, and the one ask of it is drawn once', async () => {
    stage.board().plantAsk(cut.id, { ...RAW, id: 'call-2' });
    assert.equal(closesOwed(kept(cut.chat), [{ ...RAW, id: 'call-2' }]), true, 'her words asked afresh are a mark the keeper owes');
    assert.deepEqual(await run(recordAsks(cut.id, cut.chat)), [], 'the same words are written down as no second ask');
    assert.deepEqual(
      kept(cut.chat).closed.map((mark) => mark.how),
      ['cut', 'again'],
    );
    const drawn = asksOf(cut.chat);
    assert.deepEqual(
      drawn.map((one) => one.id),
      ['q:call-1'],
      'the chat draws the one question it is, whatever call of hers is holding it',
    );
    assert.equal(asksWaiting(drawn), 1, 'and it waits on the person once, never twice and never nil');
    assert.equal(presenceOf('idle', 0, drawn, undefined).waitsOnYou, 1);
  });
  s.test(
    'a question cut, asked again, and answered then goes to the call that is waiting for it, and is said to her no second time',
    async () => {
      const { id, chat } = await filed('again', 'working');
      stage.board().plantAsk(id, RAW);
      await run(recordAsks(id, chat));
      stage.board().cutAsks(id);
      await run(recordAsks(id, chat));
      stage.board().plantAsk(id, { ...RAW, id: 'call-2' });
      Effect.runSync(appendAnswer(chat, { id: 'call-1', at: new Date().toISOString(), answers: { [QUESTION]: 'Cut it on read' } }));
      await run(recordAsks(id, chat));
      assert.deepEqual(
        kept(chat).closed.map((mark) => [mark.how, mark.call]),
        [
          ['cut', undefined],
          ['again', 'call-2'],
        ],
        'the mark that says her words are asked again names the call asking them',
      );
      assert.deepEqual(
        answeredIn(id).map((one) => one.id),
        ['call-2'],
        'the answer the person gave the first call is written into the call holding the question now',
      );
      const carried = await run(answersDue(id, chat));
      assert.deepEqual(carried.mark, ['call-1'], 'and the beat after finds that call took it: nothing is owed her but the mark');
      assert.deepEqual(saidTo(id), [], 'nothing of it is said as words: her call did wait for the person, under its own id');
      assert.deepEqual(
        kept(chat).done.map((m) => [m.id, m.how]),
        [['call-1', 'mark']],
      );
      assert.equal(answersOwed(kept(chat)), false);
    },
  );
  s.test('her words asked under a call no mark of them names are marked as asked again, cut or not', async () => {
    const { id, chat } = await filed('unseen', 'working');
    stage.board().plantAsk(id, RAW);
    await run(recordAsks(id, chat));
    stage.board().cutAsks(id);
    stage.board().plantAsk(id, { ...RAW, id: 'call-2' });
    assert.equal(
      closesOwed(kept(chat), [{ ...RAW, id: 'call-2' }]),
      true,
      'a beat that never saw the cut still owes the mark of the new call',
    );
    await run(recordAsks(id, chat));
    assert.deepEqual(
      kept(chat).closed.map((mark) => [mark.how, mark.call]),
      [['again', 'call-2']],
    );
    assert.equal(closesOwed(kept(chat), [{ ...RAW, id: 'call-2' }]), false, 'and once the mark names the call, nothing more is owed');
    assert.equal(asksWaiting(asksOf(chat)), 1);
  });
  s.test(
    'REFUSED: a harness that cannot say what its session holds open closes nothing, nor does a look that read no session',
    async () => {
      const { id, chat } = await filed('unsaid-asks', 'working');
      Effect.runSync(appendAsk(chat, held));
      assert.equal(closesOwed(kept(chat), undefined), false, 'an absence read off a harness that does not report asks is no absence');
      await run(recordAsks(id, chat));
      assert.deepEqual(kept(chat).closed, [], 'her task says nothing of its asks, so nothing of the person’s question is closed');
      assert.equal(asksWaiting(asksOf(chat)), 1);
    },
  );
});
