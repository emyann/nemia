/**
 * The chat's rows: a store that holds none reads as empty and gains no database, each part reads back in order, the read mark is
 * replaced, two chats of one store are apart, an ask line is read with its kind (none a question), and a row that does not decode is
 * refused, naming its table.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Effect } from 'effect';
import { scratch } from 'test-kit/scratch';
import { keyspaceFile, storeKeyspace } from '../keyspace/keyspace.store.ts';
import type { ChatAt } from './chat.model.ts';
import {
  appendAnswer,
  appendAnswerDone,
  appendAsk,
  appendAskClosed,
  appendDelivered,
  appendOutbox,
  appendStop,
  chatStamp,
  readChat,
  writeReadMark,
} from './chat.store.ts';

const AT = '2026-10-15T12:00:00.000Z';
const EMPTY = { outbox: [], delivered: [], stops: [], asks: [], answers: [], done: [], closed: [], read: undefined };

/** A chat in a store of its own. */
const fresh = () => ({ home: scratch('wf-chat-store-'), chat: 'hers' }) satisfies ChatAt;

/** The row `doc` of `part` put in the chat as no writer writes it. */
const planted = (at: ChatAt, part: string, doc: string) =>
  Effect.flatMap(storeKeyspace(at.home), (keyspace) =>
    keyspace.within((tx) => tx.rows.run('INSERT INTO chat_lines (chat, part, doc) VALUES (?, ?, ?)', [at.chat, part, doc])),
  );

describe("the chat's rows: read back in order by part, and a row that does not decode refused", () => {
  test('a store with no database reads as empty, and the read makes none', () => {
    const at = fresh();
    assert.deepEqual(Effect.runSync(readChat(at)), EMPTY);
    assert.equal(Effect.runSync(chatStamp(at)), '');
    assert.equal(fs.existsSync(keyspaceFile(at.home)), false);
  });

  test('what is appended reads back in its part, in order, the read mark is the last written, and another chat holds none of it', () => {
    const at = fresh();
    const outbox = [
      { id: 'o1', at: AT, text: 'one' },
      { id: 'o2', at: AT, text: 'two\nlines', from: { kind: 'agent', name: 'operator' } as const },
    ];
    const delivered = { id: 'o1', said: AT, attempt: 1 };
    const stops = [
      { at: AT, attempt: 1 },
      { at: AT, attempt: 2, task: 't' },
    ];
    const answer = { id: 'q1', at: AT, answers: { 'Which?': 'One' } };
    const done = { id: 'q1', how: 'words', at: AT } as const;
    const closed = { id: 'q1', how: 'again', at: AT, call: 'q2' } as const;
    const read = { through: 'm:1:b', at: AT };
    const stamps = Effect.runSync(
      Effect.gen(function* () {
        for (const entry of outbox) yield* appendOutbox(at, entry);
        yield* appendDelivered(at, delivered);
        for (const stop of stops) yield* appendStop(at, stop);
        yield* appendAnswer(at, answer);
        yield* appendAnswerDone(at, done);
        yield* appendAskClosed(at, closed);
        const lines = yield* chatStamp(at);
        yield* writeReadMark(at, { through: 'm:1:a', at: AT });
        const marked = yield* chatStamp(at);
        yield* writeReadMark(at, read);
        return [lines, marked, yield* chatStamp(at), yield* chatStamp(at)];
      }),
    );
    assert.deepEqual(Effect.runSync(readChat(at)), {
      ...EMPTY,
      outbox,
      delivered: [delivered],
      stops,
      answers: [answer],
      done: [done],
      closed: [closed],
      read,
    });
    assert.deepEqual(Effect.runSync(readChat({ ...at, chat: 'another' })), EMPTY);
    assert.equal(new Set(stamps).size, 3, 'the stamp moves with each write, the read mark included, and with no read');
  });

  test('an ask line that says no kind reads as a question, and a permission reads back with its facts', () => {
    const at = fresh();
    const question = {
      question: 'Which?',
      header: 'Pick',
      options: [{ label: 'One', description: 'the one', recommended: true }],
      multiSelect: false,
    };
    const permission = { tool: 'Bash', command: 'git push', always: false, defaultToNo: true };
    const saving = { tool: 'Bash', command: 'ls', always: true, defaultToNo: false, saves: ['Bash(ls *)'] };
    const asked = { kind: 'permission' as const, at: AT, questions: [question] };
    const chat = Effect.runSync(
      Effect.gen(function* () {
        yield* planted(at, 'asks', JSON.stringify({ id: 'call-1', at: AT, questions: [question] }));
        yield* appendAsk(at, { ...asked, id: 'toolu-1', permission });
        yield* appendAsk(at, { ...asked, id: 'toolu-2', permission: saving });
        return yield* readChat(at);
      }),
    );
    assert.deepEqual(chat.asks, [
      { id: 'call-1', at: AT, kind: 'question', questions: [question] },
      { ...asked, id: 'toolu-1', permission },
      { ...asked, id: 'toolu-2', permission: saving },
    ]);
  });

  test('REFUSED: a row that is no line of its part, never read as saying nothing', () => {
    for (const [part, doc] of [
      ['stops', JSON.stringify({ at: AT })],
      ['delivered', JSON.stringify({ id: 'o2' })],
      ['asks', JSON.stringify({ id: 'call-1', at: AT, kind: 'plan', questions: [] })],
      ['outbox', 'not json'],
    ] as const) {
      const at = fresh();
      const refused = Effect.runSync(Effect.flip(Effect.andThen(planted(at, part, doc), readChat(at))));
      assert.equal(refused._tag, 'Invalid');
      assert.deepEqual('details' in refused && refused.details, { causes: [{ reason: 'FieldValueInvalid', field: 'chat_lines' }] }, part);
    }
  });

  test('REFUSED: a read mark that names nothing read through, by its own table', () => {
    const at = fresh();
    const refused = Effect.runSync(Effect.flip(Effect.andThen(writeReadMark(at, { through: '', at: AT }), readChat(at))));
    assert.equal(refused._tag, 'Invalid');
    assert.deepEqual('details' in refused && refused.details, { causes: [{ reason: 'FieldValueInvalid', field: 'chat_reads' }] });
  });
});
