/**
 * Claude Code's transcript lines as they enter the runtime: each line of a kind the runtime reads decoded by its schema here
 * (`LINES`), where a reader reads it. Only a line that parses as a JSON object whose `type` is one the reader reads is decoded; a
 * line torn mid-write, a line that is no JSON object, and a line of any other type pass undecoded.
 *
 * Every field but `type`, and `message` on a `user` or `assistant` line, may be absent, and an absent field means what it always
 * has to the reader. A field that is there has the shape the runtime reads, or the line is refused with words that name it, its
 * first wrong field and the fix (`decodeLine`): a refused line is never read as saying nothing.
 */
import { Option, Result, Schema } from 'effect';
import { firstRefusal, noneOf } from '../../core/index.ts';

const Count = Schema.Natural;

const Time = Schema.String.check(Schema.makeFilter((t: string) => Number.isFinite(Date.parse(t)), { expected: 'a date and time' }));

/** A block whose `type` is none of `known`'s: only its `type` is checked. */
const otherThan = (known: { readonly discriminants: ReadonlyArray<PropertyKey> }) =>
  Schema.Struct({ type: noneOf(known, (t) => `the fields of a ${t} block`) });

const TextBlock = Schema.Struct({ type: Schema.Literal('text'), text: Schema.optionalKey(Schema.String) });

/** The blocks of a tool's result the runtime reads, its text: `ResultTexts.guards` narrows a decoded block to one. */
export const ResultTexts = Schema.Union([TextBlock]).pipe(Schema.toTaggedUnion('type'));

/** A block of thinking, `thinking` or `redacted_thinking`: one struct each, so a union picks the one its `type` names. */
const thinkingBlock = <T extends string>(type: T) =>
  Schema.Struct({ type: Schema.Literal(type), thinking: Schema.optionalKey(Schema.String) });

const ToolUseBlock = Schema.Struct({
  type: Schema.Literal('tool_use'),
  id: Schema.optionalKey(Schema.String),
  name: Schema.optionalKey(Schema.String),
  input: Schema.optionalKey(Schema.Unknown),
});

const ToolResultBlock = Schema.Struct({
  type: Schema.Literal('tool_result'),
  tool_use_id: Schema.optionalKey(Schema.String),
  content: Schema.optionalKey(Schema.Union([Schema.String, Schema.Array(Schema.Union([...ResultTexts.members, otherThan(ResultTexts)]))])),
  is_error: Schema.optionalKey(Schema.Boolean),
});

/** The content blocks the runtime reads, by `type`: `Blocks.guards` narrows a decoded block to one of them. */
export const Blocks = Schema.Union([
  TextBlock,
  thinkingBlock('thinking'),
  thinkingBlock('redacted_thinking'),
  ToolUseBlock,
  ToolResultBlock,
]).pipe(Schema.toTaggedUnion('type'));

const Block = Schema.Union([...Blocks.members, otherThan(Blocks)]);

/** A content block of a conversation line, as `Block` decodes it. */
export type ContentBlock = typeof Block.Type;

const Content = Schema.Union([Schema.String, Schema.Array(Block)]);

const Said = {
  uuid: Schema.optionalKey(Schema.String),
  timestamp: Schema.optionalKey(Time),
  isMeta: Schema.optionalKey(Schema.Boolean),
  isSidechain: Schema.optionalKey(Schema.Boolean),
};

/** A response's token counts, as the API gives them: either cache count may be `null`, which is read as none. */
const TokensSchema = Schema.Struct({
  input_tokens: Schema.optionalKey(Count),
  output_tokens: Schema.optionalKey(Count),
  cache_creation_input_tokens: Schema.optionalKey(Schema.NullOr(Count)),
  cache_read_input_tokens: Schema.optionalKey(Schema.NullOr(Count)),
});

const ModelUsageSchema = Schema.Struct({
  inputTokens: Schema.optionalKey(Count),
  cacheReadInputTokens: Schema.optionalKey(Count),
  cacheCreationInputTokens: Schema.optionalKey(Count),
  outputTokens: Schema.optionalKey(Count),
});

/** Where a line's words came from, as Claude Code writes it: `human` for a person typing into the session, `peer` for another process. */
const Origin = Schema.Struct({ kind: Schema.optionalKey(Schema.String) });

const QueuedCommand = Schema.Struct({
  type: Schema.Literal('queued_command'),
  prompt: Schema.optionalKey(Content),
  commandMode: Schema.optionalKey(Schema.String),
  origin: Schema.optionalKey(Origin),
});

/**
 * The spend Claude Code tells a session with a dollar cap (`maxBudgetUsd`) before each request, written into its transcript as an
 * attachment: `used` the attempt's own spend so far and `total` its own cap, in dollars (`docs/harness.md`, *What a session has spent*).
 */
const BudgetUsd = Schema.Struct({
  type: Schema.Literal('budget_usd'),
  used: Schema.Finite.check(Schema.isGreaterThanOrEqualTo(0)),
  total: Schema.Finite.check(Schema.isGreaterThanOrEqualTo(0)),
  remaining: Schema.Finite,
});

/** The attachments the runtime reads, by `type`: `Attachments.guards` narrows a decoded attachment to one of them. */
export const Attachments = Schema.Union([QueuedCommand, BudgetUsd]).pipe(Schema.toTaggedUnion('type'));

/**
 * The lines of a Claude Code transcript the runtime reads, by `type`, in what it reads of each; every other key is not checked. A
 * field the runtime starts reading is added here.
 * Exported only for the tests that import it.
 */
export const LINES = {
  user: Schema.Struct({
    type: Schema.Literal('user'),
    ...Said,
    origin: Schema.optionalKey(Origin),
    message: Schema.Struct({ content: Schema.optionalKey(Content) }),
  }),
  assistant: Schema.Struct({
    type: Schema.Literal('assistant'),
    ...Said,
    message: Schema.Struct({
      id: Schema.optionalKey(Schema.String),
      content: Schema.optionalKey(Content),
      usage: Schema.optionalKey(TokensSchema),
    }),
  }),
  system: Schema.Struct({
    type: Schema.Literal('system'),
    ...Said,
    subtype: Schema.optionalKey(Schema.String),
    content: Schema.optionalKey(Schema.String),
    compactMetadata: Schema.optionalKey(Schema.Struct({ preTokens: Schema.optionalKey(Count) })),
  }),
  attachment: Schema.Struct({
    type: Schema.Literal('attachment'),
    ...Said,
    attachment: Schema.optionalKey(Schema.Union([...Attachments.members, otherThan(Attachments)])),
  }),
  'cost-state': Schema.Struct({
    type: Schema.Literal('cost-state'),
    totalCostUSD: Schema.optionalKey(Schema.Finite),
    totalAPIDuration: Schema.optionalKey(Schema.Finite),
    totalToolDuration: Schema.optionalKey(Schema.Finite),
    startTime: Schema.optionalKey(Schema.Finite),
    hasUnknownModelCost: Schema.optionalKey(Schema.Boolean),
    modelUsage: Schema.optionalKey(Schema.Record(Schema.String, ModelUsageSchema)),
  }),
  'agent-name': Schema.Struct({ type: Schema.Literal('agent-name'), agentName: Schema.optionalKey(Schema.String) }),
};

/**
 * A kind of line the runtime reads: a `type` of `LINES`.
 * Exported only for the tests that import it.
 */
export type LineKind = keyof typeof LINES;

/** A line of one of `kinds`, as its schema in `LINES` decodes it. */
export type Line<K extends LineKind> = (typeof LINES)[K]['Type'];

const KINDS = Object.keys(LINES) as LineKind[];

const DECODERS = Object.fromEntries(KINDS.map((k) => [k, Schema.decodeUnknownResult(LINES[k] as Schema.Codec<unknown>)])) as Record<
  LineKind,
  (entry: unknown) => Result.Result<unknown, Schema.SchemaError>
>;

const Timed = Schema.Struct({ timestamp: Schema.optionalKey(Time) });

const TIMED = Schema.decodeUnknownResult(Timed);

const FIX =
  'A transcript that holds it is not read until it decodes, never read as saying nothing: run a Claude Code whose transcript' +
  ' lines this runtime reads, or a runtime whose schema for the line in `harness/claude/lines.ts` reads this one.';

/** The `type` of `entry` when it is a JSON object whose `type` is one of `kinds`, or `undefined` for anything else. */
const kindOf = <K extends LineKind>(entry: unknown, kinds: readonly K[]) => {
  if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) return undefined;
  const { type } = entry as { type?: unknown };
  return kinds.find((k) => k === type);
};

/** Why `entry`, a `kind` line at `where`, is refused: the line, its first wrong field, what is there, and the fix. */
const refusal = (where: string, kind: LineKind, entry: unknown, schema: Schema.Decoder<unknown>) => {
  const { path, words } = firstRefusal(schema, entry, 'Claude Code writes');
  const field = path.length ? `\`${path.map(String).join('.')}\`` : 'shape';
  return `${where} is ${kind.startsWith('a') ? 'an' : 'a'} \`${kind}\` line whose ${field} ${words}. ${FIX}`;
};

/**
 * A parsed transcript line decoded when its `type` is one of `kinds`: `{ line }` when it decodes, `{ wrong }` when it does not (a
 * sentence that names `where` the line is, its kind, its first wrong field and the fix, quoting at most 60 characters of what it
 * found), and `undefined` for any other value, a line of another type included.
 * @param entry The line, parsed from its JSON.
 * @param kinds The line types to decode; a line of any other type is left unread.
 * @param where Where the line is, as a refusal names it: its offset, and its transcript's path where known.
 */
export const decodeLine = <K extends LineKind>(entry: unknown, kinds: readonly K[], where: string) => {
  const kind = kindOf(entry, kinds);
  if (kind === undefined) return undefined;
  const decoded = DECODERS[kind](entry);
  const read: { line: Line<K> } | { wrong: string } = Result.isSuccess(decoded)
    ? { line: decoded.success as Line<K> }
    : { wrong: refusal(where, kind, entry, LINES[kind]) };
  return read;
};

/**
 * A transcript line's text decoded when it is a JSON object whose `type` is one of `kinds` (`decodeLine`), or `undefined` for any
 * other line, one that is no JSON included. Throws an `Error` whose message is the refusal's words when it does not decode.
 * @param text The line's text, as the transcript holds it.
 * @param kinds The line types to decode; a line of any other type is left unread.
 * @param where Where the line is, as a refusal names it: its offset, and its transcript's path where known.
 */
export const lineOf = <K extends LineKind>(text: string, kinds: readonly K[], where: string) => {
  const json = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Unknown))(text);
  if (Option.isNone(json)) return undefined;
  const entry = json.value;
  const read = decodeLine(entry, kinds, where);
  if (read && 'wrong' in read) throw new Error(read.wrong);
  return read?.line;
};

/**
 * When a transcript line says it was written, in milliseconds, or `undefined` when it is no JSON object or says no time that
 * parses. A line of a kind the runtime reads (`LINES`) has its `timestamp` checked: one there that is no date and time throws an
 * `Error` naming `where` the line is and the fix. A line of any other kind is read as it is.
 * @param text The line's text, as the transcript holds it.
 * @param where Where the line is, as a refusal names it: its offset, and its transcript's path where known.
 */
export const writtenAt = (text: string, where: string) => {
  const json = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Unknown))(text);
  if (Option.isNone(json)) return undefined;
  const entry = json.value;
  if (typeof entry !== 'object' || entry === null) return undefined;
  const kind = kindOf(entry, KINDS);
  if (kind !== undefined) {
    const timed = TIMED(entry);
    if (Result.isFailure(timed)) throw new Error(refusal(where, kind, entry, Timed));
  }
  const { timestamp } = entry as { timestamp?: unknown };
  const at = typeof timestamp === 'string' ? Date.parse(timestamp) : NaN;
  return Number.isFinite(at) ? at : undefined;
};
