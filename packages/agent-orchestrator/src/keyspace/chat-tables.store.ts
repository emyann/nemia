/**
 * The migration `0039_chat` of the keyspace (`schema.store.ts`): a chat's record is rows, which `src/chat/chat.store.ts` alone writes and
 * reads after it. It makes the tables and, for the store being opened, makes rows once of what an earlier release kept of Nemia's chat in
 * files, `nemia/chat/`: each part's `.jsonl` line by line, in order, and `read.json`, the person's read mark. `speakers.json`, which
 * nothing read any more, is moved aside with them.
 *
 * A file whose every line reads is moved under `imported/state/`; one that does not stays, its lines that read made rows, and the feed
 * names it (`state-files.store.ts`). Where a file of the keeper's marks does not read whole, what no mark names is taken as carried
 * (`marksAssumed`): a message said twice, or an allow rule the person took back kept again, is worse than a message to send again. The feed
 * says how many.
 */
import path from 'node:path';
import { Effect, Option } from 'effect';
import { SqlClient } from 'effect/sql';
import { CHAT_LINES, readMarkIn, type ChatPart } from '../chat/chat.model.ts';
import { marksAssumed } from '../chat/marks-assumed.ts';
import type { StateFileLeft } from '../store-files/imported.model.ts';
import { StoreOpened } from './headers-moved.store.ts';
import { importEnded, movedAside, oldText, removedEmpty, UNREAD, unreadOf } from './state-files.store.ts';

/** The folder an earlier release kept the chat in, from the store's root, and the name its rows are kept under. */
const [FOLDER, CHAT] = [path.join('nemia', 'chat'), 'nemia'];

/** Where the file `name` of the chat was, from the store's root. */
const fileOf = (name: string) => path.join(FOLDER, name);

/** The lines of the part `part` as its old file holds them: those that read, and why the file is left, undefined where each did. */
const linesOf = <A>(home: string, part: ChatPart, lineIn: (text: string) => Option.Option<A>) => {
  const at = fileOf(`${part}.jsonl`);
  const old = oldText(home, at);
  if (old?.text === undefined) return { part, at, lines: [], left: old?.left };
  const all = old.text.split('\n').filter((line) => line.trim() !== '');
  const lines = all.flatMap((text) => Option.toArray(Option.map(lineIn(text), (value) => ({ text, value }))));
  return { part, at, lines, left: unreadOf(all.length, lines.length) };
};

/** The ids the lines of a part name. */
const idsOf = (of: { readonly lines: readonly { readonly value: { readonly id: string } }[] }) => of.lines.map(({ value }) => value.id);

/** How many of something are taken as carried, in words, or nothing where none is. */
const assumedWords = (ids: readonly string[], one: string, many: string) =>
  ids.length === 0 ? '' : `; ${ids.length} ${ids.length === 1 ? one : many} taken as carried and not said to Nemia again`;

/**
 * What the old files hold of the chat, and what is taken as carried where the marks do not say: the messages, and the answers, of each the
 * file that did not read whole. An answer is asked of the file of the answers carried, then of the one that says which call asked, and last
 * of the one that holds its ask, since nothing could carry an answer to an ask that did not read.
 */
const keptIn = (home: string) => {
  const outbox = linesOf(home, 'outbox', CHAT_LINES.outbox);
  const delivered = linesOf(home, 'delivered', CHAT_LINES.delivered);
  const stops = linesOf(home, 'stops', CHAT_LINES.stops);
  const asks = linesOf(home, 'asks', CHAT_LINES.asks);
  const answers = linesOf(home, 'answers', CHAT_LINES.answers);
  const done = linesOf(home, 'answers-done', CHAT_LINES['answers-done']);
  const closed = linesOf(home, 'asks-closed', CHAT_LINES['asks-closed']);
  const messages = marksAssumed(idsOf(outbox), idsOf(delivered), delivered.left === undefined);
  const byDone = marksAssumed(idsOf(answers), idsOf(done), done.left === undefined);
  const byClosed = marksAssumed(idsOf(answers), [...idsOf(done), ...byDone], closed.left === undefined);
  const asked = new Set(idsOf(asks));
  const unasked = idsOf(answers).filter((id) => !asked.has(id));
  const byAsks = marksAssumed(unasked, [...idsOf(done), ...byDone, ...byClosed], asks.left === undefined);
  const said = new Set(messages);
  return {
    parts: [outbox, delivered, stops, asks, answers, done, closed],
    assumed: {
      messages: outbox.lines.flatMap(({ value }) => (said.has(value.id) ? [{ id: value.id, at: value.at }] : [])),
      answers: [...byDone, ...byClosed, ...byAsks],
    },
    words: {
      delivered: assumedWords(messages, 'message no mark names is', 'messages no mark names are'),
      'answers-done': assumedWords(byDone, 'answer no mark names is', 'answers no mark names are'),
      'asks-closed': assumedWords(byClosed, 'answer no mark names is', 'answers no mark names are'),
      asks: assumedWords(byAsks, 'answer whose ask is not read is', 'answers whose asks are not read are'),
    } as Partial<Record<ChatPart, string>>,
  };
};

/** The person's read mark made a row: why its file is left, or undefined. */
const markImported = Effect.fnUntraced(function* (home: string) {
  const sql = yield* SqlClient.SqlClient;
  const old = oldText(home, fileOf('read.json'));
  if (old?.text === undefined) return old?.left;
  const mark = Option.getOrUndefined(readMarkIn(old.text));
  if (mark === undefined) return UNREAD;
  yield* sql`INSERT INTO chat_reads (chat, through, at) VALUES (${CHAT}, ${mark.through}, ${mark.at})`;
  return undefined;
});

/** The old files of the chat of the store `home` made rows, those that read whole moved aside and the others marked for the feed. */
const imported = Effect.fnUntraced(function* (home: string) {
  const sql = yield* SqlClient.SqlClient;
  const line = (part: ChatPart, doc: string) => sql`INSERT INTO chat_lines (chat, part, doc) VALUES (${CHAT}, ${part}, ${doc})`;
  const { parts, assumed, words } = keptIn(home);
  for (const { part, lines } of parts) for (const { text } of lines) yield* line(part, text);
  for (const { id, at } of assumed.messages) yield* line('delivered', JSON.stringify({ id, said: at, attempt: 1 }));
  const now = new Date().toISOString();
  for (const id of assumed.answers) yield* line('answers-done', JSON.stringify({ id, how: 'mark', at: now }));
  const files: readonly { at: string; why: string | undefined }[] = [
    ...parts.map(({ part, at, left }) => ({ at, why: left === undefined ? movedAside(home, at) : `${left}${words[part] ?? ''}` })),
    { at: fileOf('read.json'), why: (yield* markImported(home)) ?? movedAside(home, fileOf('read.json')) },
    { at: fileOf('speakers.json'), why: movedAside(home, fileOf('speakers.json'), 'nothing reads it') },
  ];
  removedEmpty(path.join(home, FOLDER));
  yield* importEnded(
    home,
    files.flatMap<StateFileLeft>(({ at, why }) => (why === undefined ? [] : [{ at, why }])),
  );
});

/**
 * The tables of the chats, neither a kind, so a write of one moves no revision: `chat_lines`, a row for each line of a chat's record, in
 * the order they were written, by the chat's name and the part it is of; and `chat_reads`, how far the person read each. Then the files of
 * an earlier release, made rows (`imported`).
 */
export const chatTables = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  yield* sql`CREATE TABLE chat_lines
(
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	chat TEXT NOT NULL,
	part TEXT NOT NULL,
	doc TEXT NOT NULL
)`;
  yield* sql`CREATE INDEX chat_lines_chat_index ON chat_lines (chat, id)`;
  yield* sql`CREATE TABLE chat_reads
(
	chat TEXT PRIMARY KEY NOT NULL,
	through TEXT NOT NULL,
	at TEXT NOT NULL
)`;
  const home = yield* StoreOpened;
  if (home !== undefined) yield* imported(home);
});
