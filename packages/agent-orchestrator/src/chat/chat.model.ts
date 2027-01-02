/**
 * The lines of a chat's record as the store keeps them: the part each is of (`ChatPart`), and how the text of a line of each part, and of
 * the person's read mark, is decoded. The chat's store reads its rows with it (`chat.store.ts`), and the migration that made rows of the
 * files an earlier release kept them in (`src/keyspace/chat-tables.store.ts`). Pure.
 */
import { Schema } from 'effect';

/** Which chat: the store's root folder, and the name of the chat in it. */
export type ChatAt = { readonly home: string; readonly chat: string };

const Moment = Schema.String.check(Schema.isNonEmpty());

/** Who wrote an entry: a line written with none is the person's. */
const SpeakerSchema = Schema.Union([
  Schema.Struct({ kind: Schema.Literal('agent'), name: Moment }),
  Schema.Struct({ kind: Schema.Literal('person') }),
]);
const OutboxSchema = Schema.Struct({ id: Moment, at: Moment, text: Schema.String, from: Schema.optionalKey(SpeakerSchema) });
const DeliveredSchema = Schema.Struct({ id: Moment, said: Moment, attempt: Schema.Finite });
const ReadSchema = Schema.Struct({ through: Moment, at: Moment });

const OptionSchema = Schema.Struct({ label: Schema.String, description: Schema.String, recommended: Schema.Boolean });

const QuestionSchema = Schema.Struct({
  question: Moment,
  header: Schema.String,
  options: Schema.mutable(Schema.Array(OptionSchema)),
  multiSelect: Schema.Boolean,
});

const PermissionSchema = Schema.Struct({
  tool: Schema.String,
  command: Schema.optionalKey(Schema.String),
  title: Schema.optionalKey(Schema.String),
  displayName: Schema.optionalKey(Schema.String),
  description: Schema.optionalKey(Schema.String),
  decisionReason: Schema.optionalKey(Schema.String),
  blockedPath: Schema.optionalKey(Schema.String),
  always: Schema.Boolean,
  defaultToNo: Schema.Boolean,
  saves: Schema.optionalKey(Schema.mutable(Schema.Array(Schema.String))),
});

/** An ask's line: a line that says no kind is a question, as every line written before a permission was an ask. */
const AskSchema = Schema.Struct({
  id: Moment,
  at: Moment,
  kind: Schema.optionalKey(Schema.Literals(['question', 'permission'])),
  questions: Schema.mutable(Schema.Array(QuestionSchema)),
  permission: Schema.optionalKey(PermissionSchema),
});
const AnswerSchema = Schema.Struct({ id: Moment, at: Moment, answers: Schema.Record(Schema.String, Schema.String) });
const AnswerDoneSchema = Schema.Struct({ id: Moment, how: Schema.Literals(['return', 'words', 'mark']), at: Moment });
const AskCloseSchema = Schema.Struct({ id: Moment, how: Schema.Literals(['cut', 'again']), at: Moment, call: Schema.optionalKey(Moment) });

/** One turn the person stopped: when they stopped it, which attempt was answering, and of which task (absent on an older line). */
const StopSchema = Schema.Struct({ at: Moment, attempt: Schema.Finite, task: Schema.optionalKey(Schema.String) });

/** What takes the text of a line: what `schema` decodes of it, or none where it does not read. */
const lineIn = <S extends Schema.Decoder<unknown>>(schema: S) => Schema.decodeUnknownOption(Schema.fromJsonString(schema));

/**
 * The parts of a chat's record, each with what decodes a line of it, and one writer each: what was written to it (`outbox`, `chatSay`), the
 * keeper's marks of what it delivered (`delivered`, the delivery), the turns the person stopped (`stops`, `chatStop`), the asks the keeper
 * saw waiting on the person (`asks`, the keeper's record), their answers to them (`answers`, `chatAnswer`), the keeper's marks of each
 * answer owed no longer (`answers-done`, the delivery) and of an ask whose call is gone or asking again (`asks-closed`, the keeper's
 * record).
 */
export const CHAT_LINES = {
  outbox: lineIn(OutboxSchema),
  delivered: lineIn(DeliveredSchema),
  stops: lineIn(StopSchema),
  asks: lineIn(AskSchema),
  answers: lineIn(AnswerSchema),
  'answers-done': lineIn(AnswerDoneSchema),
  'asks-closed': lineIn(AskCloseSchema),
};

/** A part of a chat's record. */
export type ChatPart = keyof typeof CHAT_LINES;

/** The person's read mark as its text, or none where it does not read as one. */
export const readMarkIn = lineIn(ReadSchema);
