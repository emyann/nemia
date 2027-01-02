/**
 * Nemia's chat made rows at the upgrade (`chat-tables.store.ts`), over a store the release before left at migration 38: every line of
 * its files is in its part, in order, with the read mark, and the files under `imported/state/`; an open cut after the files moved
 * imports them at the next; a file that does not read whole stays where it is, its good lines taken, and is said once on the feed, beside
 * what an import of the same open left; and where a file of marks does not read whole, what no mark names is taken as carried.
 * What the keeper then does with such a chat is `test/chat-imported.test.ts`'s.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Effect, Exit, Logger, Scope } from 'effect';
import { scratch } from 'test-kit/scratch';
import { NO_CHAT, NO_DAEMON_STATE } from '../../test/daemon-state-before.ts';
import { readChat } from '../chat/chat.store.ts';
import { answersOwed, outboxOwed } from '../chat/say.verb.ts';
import { stateLeftSaid } from '../store-files/imported-folder.store.ts';
import { keyspaceFile, keyspaceIn } from './keyspace.store.ts';

const ROOT = scratch('wf-chat-tables-');

/** Opens the store `home` and closes it: whether it opened, and what was logged. */
const opens = async (home: string) => {
  const logged: string[] = [];
  const keeper = Logger.make(({ message }) => void logged.push((Array.isArray(message) ? message : [message]).join(' ')));
  const scope = Scope.makeUnsafe();
  const exit = await Effect.runPromiseExit(keyspaceIn(keyspaceFile(home), scope).pipe(Effect.provide(Logger.layer([keeper]))));
  await Effect.runPromise(Scope.close(scope, Exit.void));
  return { opened: Exit.isSuccess(exit), logged: logged.join(' ') };
};

/** What `use` answers over the database of the store `home`. */
const over = <A>(home: string, use: (db: DatabaseSync) => A) => {
  const db = new DatabaseSync(keyspaceFile(home));
  try {
    return use(db);
  } finally {
    db.close();
  }
};

const AT = '2026-10-15T12:00:00.000Z';
const question = {
  question: 'Which?',
  header: 'Pick',
  options: [{ label: 'One', description: 'the one', recommended: true }],
  multiSelect: false,
};
const outbox = [
  { id: 'o1', at: AT, text: 'one' },
  { id: 'o2', at: AT, text: 'two', from: { kind: 'agent', name: 'operator' } },
];
const delivered = outbox.map(({ id }) => ({ id, said: AT, attempt: 1 }));
const stops = [{ at: AT, attempt: 1 }];
const asks = [{ id: 'q1', at: AT, questions: [question] }];
const answers = [{ id: 'q1', at: AT, answers: { 'Which?': 'One' } }];
const done = [{ id: 'q1', how: 'words', at: AT }];
const closed = [{ id: 'q1', how: 'again', at: AT, call: 'q2' }];
const read = { through: 'm:1:b', at: AT };

const jsonl = (...lines: readonly unknown[]) => lines.map((line) => `${JSON.stringify(line)}\n`).join('');

/** The files an earlier release kept of the chat, every line of them good, a blank line and a last one never ended among them. */
const FILES = {
  'outbox.jsonl': jsonl(...outbox).replace('\n', '\n\n'),
  'delivered.jsonl': jsonl(...delivered).trimEnd(),
  'stops.jsonl': jsonl(...stops),
  'asks.jsonl': jsonl(...asks),
  'answers.jsonl': jsonl(...answers),
  'answers-done.jsonl': jsonl(...done),
  'asks-closed.jsonl': jsonl(...closed),
  'read.json': JSON.stringify(read),
  'speakers.json': '["operator"]',
};
const NAMES = Object.keys(FILES);

/** A store an earlier release left before the migration `next`, with `files` in its chat's folder and a session beside it. */
const left = async (files: Readonly<Record<string, string>>, [back, next]: readonly [string, number] = [NO_CHAT, 39]) => {
  const home = fs.mkdtempSync(path.join(ROOT, 's-'));
  assert.ok((await opens(home)).opened);
  over(home, (db) => {
    db.exec(`${back} DELETE FROM effect_sql_migrations WHERE migration_id >= ${next}`);
    db.exec("INSERT INTO conversions (namespace, name, revision, created_revision, doc) VALUES ('', 'imported', 1, 1, '{}')");
  });
  fs.mkdirSync(path.join(home, 'nemia', 'chat'), { recursive: true });
  fs.writeFileSync(path.join(home, 'nemia', 'session.json'), '{}');
  for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(home, 'nemia', 'chat', name), text);
  return home;
};

/** All the store holds of the chat. */
const held = (home: string) => Effect.runSync(readChat({ home, chat: 'nemia' }));
const WHOLE = { outbox, delivered, stops, asks: [{ ...asks[0], kind: 'question' }], answers, done, closed, read };

const there = (home: string, ...at: string[]) => fs.existsSync(path.join(home, ...at));
/** Which of `names` are still in the chat's folder, and which are moved aside. */
const places = (home: string, names: readonly string[] = NAMES) => ({
  stay: names.filter((name) => there(home, 'nemia/chat', name)),
  moved: names.filter((name) => there(home, 'imported/state/nemia/chat', name)),
});
/** What the next sweep says on the feed of the files left, its one line. */
const said = (home: string) => Effect.runSync(stateLeftSaid(home))?.lines.map((line) => line.note);

describe("Nemia's chat of an earlier release, made rows once", () => {
  test('every line is in its part, in order, with the read mark, the files are aside and the rest of her folder is as it was', async () => {
    const home = await left(FILES);
    assert.ok((await opens(home)).opened);
    assert.deepEqual([held(home), places(home)], [WHOLE, { stay: [], moved: NAMES }]);
    assert.deepEqual(fs.readdirSync(path.join(home, 'nemia')), ['session.json']);
    assert.equal(said(home), undefined);
    const notice = over(home, (db) => db.prepare("SELECT name FROM conversions WHERE name = 'imported'").all());
    assert.deepEqual(notice, [], "the folder's notice starts again");
  });

  test('an open cut after the files moved commits nothing, and the next one imports them from where they were moved', async () => {
    const home = await left(FILES);
    over(home, (db) => db.exec("CREATE TRIGGER cut BEFORE DELETE ON conversions BEGIN SELECT RAISE(ABORT, 'cut'); END"));
    assert.equal((await opens(home)).opened, false);
    assert.deepEqual(places(home), { stay: [], moved: NAMES });
    over(home, (db) => db.exec('DROP TRIGGER cut'));
    assert.ok((await opens(home)).opened);
    assert.deepEqual([held(home), places(home)], [WHOLE, { stay: [], moved: NAMES }]);
  });

  test('a message no mark names is owed still where the marks read whole, and where there is no file of marks', async () => {
    const some: readonly Readonly<Record<string, string>>[] = [{ 'delivered.jsonl': jsonl(delivered[0]) }, {}];
    for (const marks of some) {
      const home = await left({ 'outbox.jsonl': FILES['outbox.jsonl'], ...marks });
      assert.ok((await opens(home)).opened);
      assert.equal(outboxOwed(held(home)), true);
    }
  });
});

describe('a file that does not read whole', () => {
  test('REFUSED: it is left where it is, its good lines taken, logged by its name and never its text, and said once on the feed', async () => {
    const torn = {
      'outbox.jsonl': `${jsonl(outbox[0])}{"id":"secret-word"}\n${jsonl(outbox[1])}`,
      'stops.jsonl': `${jsonl(stops[0])}{"at":"secret-word`,
      'read.json': 'secret-word',
    };
    const home = await left({ ...FILES, ...torn });
    const { opened, logged } = await opens(home);
    assert.ok(opened);
    assert.deepEqual(held(home), { ...WHOLE, read: undefined });
    const stay = Object.keys(torn);
    assert.deepEqual(places(home, stay), { stay, moved: [] });
    assert.deepEqual(
      stay.map((name) => fs.readFileSync(path.join(home, 'nemia/chat', name), 'utf8')),
      Object.values(torn),
    );
    const lines = said(home) ?? [];
    assert.equal(lines.length, 1);
    for (const words of [logged, lines.join(' ')]) {
      assert.deepEqual(
        stay.filter((name) => words.split(`nemia/chat/${name}`).length !== 2),
        [],
      );
      assert.ok(!words.includes('secret-word'));
    }
    assert.equal(said(home), undefined, 'once');
  });

  test('marks that do not read whole make nothing owed again, and the feed says how many of each are taken as carried', async () => {
    const two = [...answers, { ...answers[0], id: 'q3' }];
    const asked = jsonl(asks[0], { ...asks[0], id: 'q3' });
    for (const [broken, count, marked] of [
      [{ 'delivered.jsonl': `${jsonl(delivered[0])}{"id":` }, 1, ['q1']],
      [{ 'answers-done.jsonl': '{"id":\n' }, 2, ['q1', 'q3']],
      [{ 'asks-closed.jsonl': '{"id":\n' }, 1, ['q1', 'q3']],
      [{ 'asks.jsonl': `${jsonl(asks[0])}{"id":`, 'answers-done.jsonl': '' }, 1, ['q3']],
    ] as const) {
      const home = await left({ ...FILES, 'asks.jsonl': asked, 'answers.jsonl': jsonl(...two), ...broken });
      assert.ok((await opens(home)).opened);
      const chat = held(home);
      assert.equal(outboxOwed(chat), false);
      const ids = chat.done.map((mark) => mark.id).sort();
      assert.deepEqual(ids, marked, Object.keys(broken).join(' '));
      assert.equal(answersOwed(chat), marked.length < 2, 'an answer whose marks and ask read whole waits still');
      const line = said(home)?.join(' ') ?? '';
      assert.ok(line.includes(`; ${count} `), `the feed counts them: ${line}`);
    }
  });

  test('a file that cannot be read at all says nothing of its marks either, and does not stop the open', async () => {
    const home = await left({ 'outbox.jsonl': FILES['outbox.jsonl'] });
    fs.mkdirSync(path.join(home, 'nemia/chat/delivered.jsonl'));
    assert.ok((await opens(home)).opened);
    assert.equal(outboxOwed(held(home)), false);
    assert.ok(said(home)?.[0]?.includes('nemia/chat/delivered.jsonl'));
  });

  test("a store opened once across both imports says on the feed what each left, the daemon's state and the chat", async () => {
    const home = await left({ 'outbox.jsonl': '{"id":\n' }, [NO_DAEMON_STATE, 38]);
    fs.writeFileSync(path.join(home, 'standing.json'), '{"v":1,');
    assert.ok((await opens(home)).opened);
    const lines = said(home) ?? [];
    assert.equal(lines.length, 1);
    assert.deepEqual(
      ['standing.json', 'nemia/chat/outbox.jsonl'].filter((at) => !lines[0]?.includes(at)),
      [],
    );
  });
});
