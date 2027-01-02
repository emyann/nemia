/**
 * A chat planted in a store as its agent, its keeper and the person left it, for `testing.ts`'s seam: each line written through the
 * store that owns the table, as its one writer writes it, and a row no writer writes, which the chat refuses to read.
 */
import { Effect } from 'effect';
import type { AnswerMark, Ask, AskAnswer, AskClose, DeliveredMark, OutboxEntry, ReadMark, SourceStop } from '../src/chat/chat.ts';
import type { ChatAt } from '../src/chat/chat.model.ts';
import {
  appendAnswer,
  appendAnswerDone,
  appendAsk,
  appendAskClosed,
  appendDelivered,
  appendOutbox,
  appendStop,
  writeReadMark,
} from '../src/chat/chat.store.ts';
import { storeKeyspace } from '../src/keyspace/keyspace.store.ts';
import { nemiaChat } from '../src/nemia/nemia.store.ts';

/** What is planted of a chat, each part oldest first. */
export type PlantedChat = {
  readonly outbox?: readonly OutboxEntry[];
  readonly delivered?: readonly DeliveredMark[];
  readonly stops?: readonly SourceStop[];
  readonly asks?: readonly Ask[];
  readonly answers?: readonly AskAnswer[];
  readonly done?: readonly AnswerMark[];
  readonly closed?: readonly AskClose[];
  readonly read?: ReadMark;
};

/** The statement `text` run over the store of the chat `at`. */
const ran = (at: ChatAt, text: string, params: readonly string[]) =>
  Effect.runSync(Effect.flatMap(storeKeyspace(at.home), (keyspace) => keyspace.within((tx) => tx.rows.run(text, params))));

/**
 * The lines `what` added at the end of Nemia's chat at the store `root`.
 * @param root The store's root folder.
 * @param what The lines of each part, and the read mark.
 */
export const chatPlanted = (root: string, what: PlantedChat) => {
  const at = nemiaChat(root);
  const lines = [
    ...(what.outbox ?? []).map((line) => appendOutbox(at, line)),
    ...(what.delivered ?? []).map((line) => appendDelivered(at, line)),
    ...(what.stops ?? []).map((line) => appendStop(at, line)),
    ...(what.asks ?? []).map((line) => appendAsk(at, line)),
    ...(what.answers ?? []).map((line) => appendAnswer(at, line)),
    ...(what.done ?? []).map((line) => appendAnswerDone(at, line)),
    ...(what.closed ?? []).map((line) => appendAskClosed(at, line)),
    ...(what.read === undefined ? [] : [writeReadMark(at, what.read)]),
  ];
  Effect.runSync(Effect.all(lines, { discard: true }));
};

/**
 * All of Nemia's chat at the store `root` taken away, as if nothing was ever written to it.
 * @param root The store's root folder.
 */
export const chatDropped = (root: string) => {
  const at = nemiaChat(root);
  ran(at, 'DELETE FROM chat_lines WHERE chat = ?', [at.chat]);
  ran(at, 'DELETE FROM chat_reads WHERE chat = ?', [at.chat]);
};

/** The text of the row `chatUnreadable` plants. */
const BROKEN = 'no line of a chat';

/**
 * Nemia's chat at the store `root` made one no read takes, by a row that is no line of it, until `chatMended` takes it out.
 * @param root The store's root folder.
 */
export const chatUnreadable = (root: string) => {
  const at = nemiaChat(root);
  ran(at, "INSERT INTO chat_lines (chat, part, doc) VALUES (?, 'outbox', ?)", [at.chat, BROKEN]);
};

/**
 * What `chatUnreadable` planted taken out, so the chat reads again.
 * @param root The store's root folder.
 */
export const chatMended = (root: string) => {
  const at = nemiaChat(root);
  ran(at, 'DELETE FROM chat_lines WHERE chat = ? AND doc = ?', [at.chat, BROKEN]);
};
