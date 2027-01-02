/**
 * A chat's record, in the store's database: a row of `chat_lines` for each line of it, by the part it is of (`ChatPart`), and the person's
 * read mark, the one row of `chat_reads` the chat has. A chat is found by a name its agent gives it. One writer each part, composed on
 * read (`readChat`); a line is never rewritten, and the read mark is replaced by its one writer. Neither table is a kind: a write moves no
 * revision, and a follower looks at where the record ends (`chatStamp`).
 *
 * Beneath the verbs: it imports no runtime.
 */
import { Effect, Option } from 'effect';
import { storeKeyspace, storeKeyspaceHeld, type Cell } from '../keyspace/keyspace.store.ts';
import { Invalid } from '../refusal/refusal.ts';
import { CHAT_LINES, readMarkIn, type ChatPart, type ChatAt } from './chat.model.ts';
import type { AnswerMark, Ask, AskAnswer, AskClose, DeliveredMark, OutboxEntry, ReadMark, SourceStop } from './chat.ts';

/**
 * All a chat keeps, each part oldest first: what was written to it (an entry carries who wrote it where an agent did), the keeper's marks
 * of what it delivered, the turns the person stopped, the asks the keeper saw waiting on the person, their answers, the keeper's marks of
 * the answers owed no longer (`done`) and of what became of each ask's call (`closed`, the last of an ask's what holds), and the person's
 * read mark, undefined where they never set one.
 */
export type ChatRecord = {
  readonly outbox: readonly OutboxEntry[];
  readonly delivered: readonly DeliveredMark[];
  readonly stops: readonly SourceStop[];
  readonly asks: readonly Ask[];
  readonly answers: readonly AskAnswer[];
  readonly done: readonly AnswerMark[];
  readonly closed: readonly AskClose[];
  readonly read: ReadMark | undefined;
};

/** A row read: of `chat_lines`, or the chat's one of `chat_reads` as the part `read`, which has no id. */
type Row = { readonly id: number; readonly part: ChatPart | 'read'; readonly doc: string };

/** The refusal of a row that does not read: only Nemia writes one, and a mark skipped in silence would say a message twice. */
const unreadRow = ({ chat }: ChatAt, { id, part }: Row) => {
  const [table, where] = part === 'read' ? ['chat_reads', `chat = '${chat}'`] : ['chat_lines', `id = ${id}`];
  return new Invalid({
    message: `the row of ${table} where ${where} (${part}) is not a line of the chat's record: stop the daemon and put back a backup of db/state.db, or delete the row there (DELETE FROM ${table} WHERE ${where}) and the chat reads without it.`,
    details: { causes: [{ reason: 'FieldValueInvalid', field: table }] },
  });
};

/** The lines of `rows`, each decoded by `lineIn`, or the refusal of the first that does not read. */
const linesOf = <A>(at: ChatAt, rows: readonly Row[], lineIn: (doc: unknown) => Option.Option<A>) =>
  Effect.forEach(rows, (row) =>
    Option.match(lineIn(row.doc), { onNone: () => Effect.fail(unreadRow(at, row)), onSome: (line) => Effect.succeed(line) }),
  );

/**
 * All the chat keeps, read in one query: empty where nothing was written to it, or where the store has no database, which a read never
 * makes. An ask is a permission where its line says so and carries the call's facts, and a question otherwise, which is how a line
 * written before a permission was an ask reads. Refused (`Invalid`) for a row that does not decode, naming it.
 * @param at The chat.
 */
export const readChat = Effect.fn('readChat')(function* (at: ChatAt) {
  const keyspace = yield* storeKeyspaceHeld(at.home);
  const rows =
    keyspace === undefined
      ? []
      : yield* keyspace.rows.all<Row>(
          "SELECT id, part, doc FROM chat_lines WHERE chat = ? UNION ALL SELECT 0, 'read', json_object('through', through, 'at', at) FROM chat_reads WHERE chat = ? ORDER BY id",
          [at.chat, at.chat],
        );
  const of = (part: Row['part']) => rows.filter((row) => row.part === part);
  const outbox = yield* linesOf(at, of('outbox'), CHAT_LINES.outbox);
  const delivered = yield* linesOf(at, of('delivered'), CHAT_LINES.delivered);
  const stops = yield* linesOf(at, of('stops'), CHAT_LINES.stops);
  const asks = yield* linesOf(at, of('asks'), CHAT_LINES.asks);
  const answers = yield* linesOf(at, of('answers'), CHAT_LINES.answers);
  const done = yield* linesOf(at, of('answers-done'), CHAT_LINES['answers-done']);
  const closed = yield* linesOf(at, of('asks-closed'), CHAT_LINES['asks-closed']);
  const [read] = yield* linesOf(at, of('read'), readMarkIn);
  return {
    outbox,
    delivered,
    stops,
    asks: asks.map<Ask>(({ kind, permission, ...a }) =>
      kind === 'permission' && permission !== undefined ? { ...a, kind, permission } : { ...a, kind: 'question' },
    ),
    answers,
    done,
    closed,
    read,
  } satisfies ChatRecord;
});

/**
 * Where the chat's record ends now: its last line's id and the read mark, as one text, which moves when anything is written to it.
 * @param at The chat.
 */
export const chatStamp = Effect.fn('chatStamp')(function* (at: ChatAt) {
  const keyspace = yield* storeKeyspaceHeld(at.home);
  if (keyspace === undefined) return '';
  const [row] = yield* keyspace.rows.all<{ last: number | null; mark: string | null }>(
    "SELECT (SELECT MAX(id) FROM chat_lines WHERE chat = ?) AS last, (SELECT through || ' ' || at FROM chat_reads WHERE chat = ?) AS mark",
    [at.chat, at.chat],
  );
  return `${row?.last ?? 0} ${row?.mark ?? ''}`;
});

/** One statement of the chat's, committed before this answers. */
const written = Effect.fnUntraced(function* (at: ChatAt, text: string, params: readonly Cell[]) {
  const keyspace = yield* storeKeyspace(at.home);
  yield* keyspace.within((tx) => tx.rows.run(text, params)).pipe(Effect.catchTag('KeyRefused', (err) => Effect.die(err)));
});

/** `line` added at the end of the part `part` of the chat. */
const lineAdded = (at: ChatAt, part: ChatPart, line: unknown) =>
  written(at, 'INSERT INTO chat_lines (chat, part, doc) VALUES (?, ?, ?)', [at.chat, part, JSON.stringify(line)]);

/**
 * Appends an ask the keeper saw waiting. The keeper's record is its one writer.
 * @param at The chat.
 * @param ask The ask, a question or a permission, as the keeper saw it.
 */
export const appendAsk = (at: ChatAt, ask: Ask) => lineAdded(at, 'asks', ask);

/**
 * Appends the person's answer to one. The person's verb is its one writer.
 * @param at The chat.
 * @param answer The person's answer, by the ask's id.
 */
export const appendAnswer = (at: ChatAt, answer: AskAnswer) => lineAdded(at, 'answers', answer);

/**
 * Appends the keeper's mark of an answer owed no longer. The delivery is its one writer.
 * @param at The chat.
 * @param mark The mark: the ask's id, how the answer was delivered, and when.
 */
export const appendAnswerDone = (at: ChatAt, mark: AnswerMark) => lineAdded(at, 'answers-done', mark);

/**
 * One mark of what became of an ask's call, appended by the keeper's record alone.
 * @param at The chat.
 * @param mark The mark: the ask's id, `cut` or `again`, and when.
 */
export const appendAskClosed = (at: ChatAt, mark: AskClose) => lineAdded(at, 'asks-closed', mark);

/**
 * Appends what was written to the chat to the outbox. `chatSay` is its one writer.
 * @param at The chat.
 * @param entry The entry: its id, when, the text, and who wrote it where an agent did.
 */
export const appendOutbox = (at: ChatAt, entry: OutboxEntry) => lineAdded(at, 'outbox', entry);

/**
 * Appends the keeper's mark of an entry delivered. The delivery is its one writer.
 * @param at The chat.
 * @param mark The mark: the entry's id, when it was delivered, and to which attempt.
 */
export const appendDelivered = (at: ChatAt, mark: DeliveredMark) => lineAdded(at, 'delivered', mark);

/**
 * Appends a turn the person stopped. `chatStop` is its one writer.
 * @param at The chat.
 * @param stop When the person stopped the turn, and which attempt was answering.
 */
export const appendStop = (at: ChatAt, stop: SourceStop) => lineAdded(at, 'stops', stop);

/**
 * Writes the person's read mark in place of the one before. The person's verb is its one writer.
 * @param at The chat.
 * @param mark The newest entry the person read through, and when.
 */
export const writeReadMark = (at: ChatAt, mark: ReadMark) =>
  written(at, 'INSERT OR REPLACE INTO chat_reads (chat, through, at) VALUES (?, ?, ?)', [at.chat, mark.through, mark.at]);
