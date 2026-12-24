/**
 * The lines the runtime keeps of a Claude Code session, as they enter it: printed by `bin/ae-claude-job.ts` from the Agent SDK's
 * messages for a job, and kept by a held session's capture, which is the stream `claude -p --output-format stream-json` printed for
 * every run a former runtime stored. Each line of a kind the runtime reads is decoded by its schema here
 * (`PRINTED`), where a reader reads it. Only a line that parses as a JSON object of a kind
 * the reader reads is decoded; stderr the worker captures beside it, a line torn mid-write, a line of any other type, and a `system`
 * line of any other subtype pass undecoded.
 *
 * An absent field means what it always has to the reader. A field that is there has the shape the runtime reads, or the output is
 * refused as a whole, at its first line that does not decode, with words that name the line, its kind, its first wrong field and the
 * fix (`printedLinesOf`): one Claude Code binary prints every session's output, so a line printed otherwise says its format moved,
 * and a refused output is never read as saying nothing.
 */
import type {
  ModelUsage,
  NonNullableUsage,
  SDKAssistantMessage,
  SDKPartialAssistantMessage,
  SDKPermissionDenial,
  SDKPermissionDeniedMessage,
  SDKResultMessage,
  SDKStatusMessage,
  SDKSystemMessage,
} from '@anthropic-ai/claude-agent-sdk';
import { Option, Result, Schema } from 'effect';
import { firstRefusal, noneOf } from '../../core/index.ts';

const Count = Schema.Natural;

const Measure = Schema.Finite.check(Schema.isGreaterThanOrEqualTo(0));

/** A block whose `type` is none of `known`'s: only its `type` is checked. */
const otherThan = (known: { readonly discriminants: ReadonlyArray<PropertyKey> }) =>
  Schema.Struct({ type: noneOf(known, (t) => `the fields of a ${t} block`) });

/** Every key of `T`, of each of its members when it is a union. */
type KeyOfAny<T> = T extends unknown ? keyof T : never;

/** Each key the schema `S` reads that no member of the SDK type `Sdk` has: `never` when it reads none. */
type NotIn<Sdk, S extends Schema.Top> = Exclude<keyof S['Encoded'], KeyOfAny<Sdk>>;

/**
 * The schema `schema`, bound at compile time by `.of<Sdk>()` to the type the Agent SDK gives the value it reads: each member of `Sdk`
 * is assignable to the schema's encoded type, so a field the SDK retypes, or a key the schema needs and the SDK drops, fails the
 * typecheck in TypeScript's own words, with its path; and each key the schema reads is a key of `Sdk`, so an optional key the SDK
 * renames is refused by the key. A schema stays as lenient as it is written: what it takes beyond the SDK's type, an absent field or
 * a wider word, is a capture of an older version. A struct nested in it, and a member of a union with a catch-all, is bound on its
 * own, since assignability alone does not reach an optional key's rename there.
 * @param schema The schema of a value the runtime decodes from the SDK.
 */
export const reading = <S extends Schema.Top>(schema: S) => ({
  /**
   * `schema`, once `Sdk` is assignable to its encoded type and holds every key it reads.
   * @param _notInSdk Nothing: required only when the schema reads a key `Sdk` lacks, which the typecheck then names.
   */
  of: <Sdk extends S['Encoded']>(..._notInSdk: [NotIn<Sdk, S>] extends [never] ? [] : [NotIn<Sdk, S>]) => schema,
});

/** A block of an assistant message, as the SDK types it. */
type SdkBlock = SDKAssistantMessage['message']['content'][number];

/** An event of a partial assistant message, as the SDK types it. */
type SdkEvent = SDKPartialAssistantMessage['event'];

/** The SDK's event of `type`. */
type SdkEventOf<T extends SdkEvent['type']> = Extract<SdkEvent, { type: T }>;

/** A call the assistant makes: its id, which a denial names, its tool, and its input, typed `unknown` as the SDK types it. */
const ToolUseBlock = reading(
  Schema.Struct({
    type: Schema.Literal('tool_use'),
    id: Schema.NonEmptyString,
    name: Schema.NonEmptyString,
    input: Schema.optionalKey(Schema.Unknown),
  }),
).of<Extract<SdkBlock, { type: 'tool_use' }>>();

/** The blocks of an assistant message the runtime reads: its calls. */
const Blocks = Schema.Union([ToolUseBlock]).pipe(Schema.toTaggedUnion('type'));

/** A message begun, under `--include-partial-messages`: its id, the one its whole `assistant` lines carry. */
const StartEvent = reading(
  Schema.Struct({
    type: Schema.Literal('message_start'),
    message: reading(Schema.Struct({ id: Schema.NonEmptyString })).of<SdkEventOf<'message_start'>['message']>(),
  }),
).of<SdkEventOf<'message_start'>>();

/** A piece of text being written. */
const TextDelta = reading(Schema.Struct({ type: Schema.Literal('text_delta'), text: Schema.String })).of<
  Extract<SdkEventOf<'content_block_delta'>['delta'], { type: 'text_delta' }>
>();

/** The pieces of a block the runtime reads: its text. */
const Deltas = Schema.Union([TextDelta]).pipe(Schema.toTaggedUnion('type'));

/** A piece of a block being written: the block's place in its message, and its text when it is text. */
const DeltaEvent = reading(
  Schema.Struct({
    type: Schema.Literal('content_block_delta'),
    index: Count,
    delta: Schema.Union([...Deltas.members, otherThan(Deltas)]),
  }),
).of<SdkEventOf<'content_block_delta'>>();

/** A block written whole, by its place in its message. */
const StopEvent = reading(Schema.Struct({ type: Schema.Literal('content_block_stop'), index: Count })).of<
  SdkEventOf<'content_block_stop'>
>();

/** The events of a partial message the runtime reads: a message begun, a piece of a block, a block written whole. */
const Events = Schema.Union([StartEvent, DeltaEvent, StopEvent]).pipe(Schema.toTaggedUnion('type'));

/**
 * The parts of a line the runtime reads: a call Claude Code refused without asking — its tool, the id of its call, and the input it
 * was called with; a response's token counts, in their classes; and one model's token counts in a result's `modelUsage`, which counts
 * every model of the session, subagents included.
 */
const PARTS = {
  denial: reading(
    Schema.Struct({
      tool_name: Schema.NonEmptyString,
      tool_use_id: Schema.optionalKey(Schema.String),
      tool_input: Schema.optionalKey(Schema.Unknown),
      auto_mode_unchecked: Schema.optionalKey(Schema.String),
    }),
  ).of<SDKPermissionDenial>(),
  tokens: reading(
    Schema.Struct({
      input_tokens: Schema.optionalKey(Count),
      cache_creation_input_tokens: Schema.optionalKey(Count),
      cache_read_input_tokens: Schema.optionalKey(Count),
      output_tokens: Schema.optionalKey(Count),
    }),
  ).of<NonNullableUsage>(),
  modelTokens: reading(
    Schema.Struct({
      inputTokens: Schema.optionalKey(Count),
      cacheCreationInputTokens: Schema.optionalKey(Count),
      cacheReadInputTokens: Schema.optionalKey(Count),
      outputTokens: Schema.optionalKey(Count),
    }),
  ).of<ModelUsage>(),
};

/**
 * The lines of a session's stream the runtime reads, by kind — a `type`, and its `subtype` for a `system` line — in what it reads
 * of each; every other key is not checked. A field the runtime starts reading is added here, and each kind is bound to the SDK type
 * of the message `bin/ae-claude-job.ts` prints it from (`reading`).
 */
const PRINTED = {
  result: reading(
    Schema.Struct({
      type: Schema.Literal('result'),
      subtype: Schema.optionalKey(Schema.String),
      structured_output: Schema.optionalKey(Schema.Unknown),
      total_cost_usd: Schema.optionalKey(Measure),
      duration_api_ms: Schema.optionalKey(Measure),
      usage: Schema.optionalKey(PARTS.tokens),
      modelUsage: Schema.optionalKey(Schema.Record(Schema.String, PARTS.modelTokens)),
      permission_denials: Schema.optionalKey(Schema.Array(PARTS.denial)),
    }),
  ).of<SDKResultMessage>(),
  'system permission_denied': reading(
    Schema.Struct({
      type: Schema.Literal('system'),
      subtype: Schema.Literal('permission_denied'),
      tool_name: Schema.NonEmptyString,
      tool_use_id: Schema.optionalKey(Schema.String),
    }),
  ).of<SDKPermissionDeniedMessage>(),
  'system init': reading(
    Schema.Struct({
      type: Schema.Literal('system'),
      subtype: Schema.Literal('init'),
      cwd: Schema.optionalKey(Schema.NonEmptyString),
      model: Schema.optionalKey(Schema.NonEmptyString),
      /**
       * The version of Claude Code the process runs: absent from a capture of an older one.
       */
      claude_code_version: Schema.optionalKey(Schema.NonEmptyString),
      /**
       * The mode the turn runs in, one per turn: a model that cannot run `auto`
       * runs in `default`, and its init line says so. Read as written, never matched against the modes Claude Code has.
       */
      permissionMode: Schema.optionalKey(Schema.NonEmptyString),
    }),
  ).of<SDKSystemMessage>(),
  /**
   * A change of the session's state, read for its mode
   * alone: the `init` line can name a mode Claude Code has not yet settled, and the `status` line that follows it names the one the
   * session runs in — measured on 2.1.322: on `claude-haiku-4-5` filed in `auto`, 1 run in 10 printed `init` with `auto`
   * and then a `status` with `default`, where the other 9 printed `default` on both. Read as written, as the `init` line's is.
   */
  'system status': reading(
    Schema.Struct({
      type: Schema.Literal('system'),
      subtype: Schema.Literal('status'),
      permissionMode: Schema.optionalKey(Schema.NonEmptyString),
    }),
  ).of<SDKStatusMessage>(),
  stream_event: reading(
    Schema.Struct({
      type: Schema.Literal('stream_event'),
      event: Schema.Union([...Events.members, otherThan(Events)]),
    }),
  ).of<SDKPartialAssistantMessage>(),
  assistant: reading(
    Schema.Struct({
      type: Schema.Literal('assistant'),
      message: reading(
        Schema.Struct({
          content: Schema.Union([Schema.String, Schema.Array(Schema.Union([...Blocks.members, otherThan(Blocks)]))]),
        }),
      ).of<SDKAssistantMessage['message']>(),
    }),
  ).of<SDKAssistantMessage>(),
};

/** A kind of line the runtime reads: a key of `PRINTED`. */
export type PrintedKind = keyof typeof PRINTED;

/** A line of a kind the runtime reads, as its schema in `PRINTED` decodes it, with its kind. */
export type PrintedLine = { [K in PrintedKind]: { kind: K; line: (typeof PRINTED)[K]['Type'] } }[PrintedKind];

const KINDS = Object.keys(PRINTED) as PrintedKind[];

const DECODERS = Object.fromEntries(KINDS.map((k) => [k, Schema.decodeUnknownResult(PRINTED[k] as Schema.Codec<unknown>)])) as Record<
  PrintedKind,
  (line: unknown) => Result.Result<unknown, Schema.SchemaError>
>;

const FIX =
  'An output that holds it is refused, never read as saying nothing: run a Claude Code whose output this runtime reads — the lines' +
  " a job's own process prints from the Agent SDK's messages — or a runtime whose schema for the line in" +
  ' `PRINTED` (`harness/claude/stream.ts`) reads this one.';

/** The kind of `value` when it is a JSON object of one of `kinds`, or `undefined` for anything else. */
const kindOf = (value: unknown, kinds: readonly PrintedKind[]) => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined;
  const { type, subtype } = value as { type?: unknown; subtype?: unknown };
  const kind = type === 'system' && typeof subtype === 'string' ? `system ${subtype}` : type;
  return kinds.find((k) => k === kind);
};

/** The JSON object `text` holds, when it parses: `undefined` for a line torn mid-write, stderr, or prose. */
const parsed = (text: string) => Option.getOrUndefined(jsonOf(text));

/** A line's text decoded as JSON, or none where it is not. */
const jsonOf = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Unknown));

/**
 * The kind of the line `text`: one of `PRINTED`'s when it is a JSON object of that kind, `'other'` for a JSON object of another kind
 * or subtype, and `undefined` for a line that is no JSON object (stderr, a line torn mid-write, prose). Decodes nothing.
 * @param text One line of the session's output.
 */
export const printedKindOf = (text: string) => {
  const value = parsed(text);
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined;
  return kindOf(value, KINDS) ?? 'other';
};

/** Why `value`, a `kind` line at line `at`, is refused: the line, its kind, its first wrong field, what is there, and the fix. */
const refusal = (at: number, kind: PrintedKind, value: unknown) => {
  const { path, words } = firstRefusal(PRINTED[kind], value, 'Claude Code prints');
  const field = path.length ? `\`${path.map(String).join('.')}\`` : 'shape';
  const named = kind
    .split(' ')
    .map((k) => `\`${k}\``)
    .join(' ');
  return `line ${at} of the session's output is ${kind.startsWith('a') ? 'an' : 'a'} ${named} line whose ${field} ${words}. ${FIX}`;
};

/**
 * The lines of `kinds` in what a session's stream printed, decoded, in the order printed: `{ lines }`; or why the output is refused
 * (`wrong`, a sentence that names the line, its kind, its first wrong field and the fix, and quotes at most 60 characters of what it
 * found there). A line is parsed only when it names one of `kinds`' types.
 * @param output What the session's stream printed, line by line.
 * @param kinds The line kinds to decode; every other line is left unread.
 */
export const printedLinesOf = (output: string, kinds: readonly PrintedKind[]) => {
  const types = [...new Set(kinds.map((k) => `"${k.split(' ')[0]}"`))];
  const lines: PrintedLine[] = [];
  for (const [at, text] of output.split('\n').entries()) {
    if (!types.some((t) => text.includes(t))) continue;
    const value = parsed(text);
    const kind = kindOf(value, kinds);
    if (kind === undefined) continue;
    const decoded = DECODERS[kind](value);
    if (Result.isFailure(decoded))
      return { wrong: refusal(at + 1, kind, value) } satisfies { lines: PrintedLine[] } | { wrong: string } as
        | { lines: PrintedLine[] }
        | { wrong: string };
    lines.push({ kind, line: decoded.success } as PrintedLine);
  }
  return { lines } satisfies { lines: PrintedLine[] } | { wrong: string } as { lines: PrintedLine[] } | { wrong: string };
};

/** A line of `kind`, as its schema in `PRINTED` decodes it. */
export type Printed<K extends PrintedKind> = (typeof PRINTED)[K]['Type'];

/**
 * The mode an `init` line names, in the runtime's word (`ranIn`): Claude Code's `permissionMode`.
 * @param line The decoded `init` line.
 */
export const initRanIn = (line: Printed<'system init'>) => line.permissionMode;

/**
 * The mode a `status` line names, in the runtime's word (`ranIn`): Claude Code's `permissionMode`, absent from most of them.
 * @param line The decoded `status` line.
 */
export const statusRanIn = (line: Printed<'system status'>) => line.permissionMode;

/**
 * What a capture keeps of an `init` line: the fields a reader reads, as the line names them, but the mode, in the runtime's word
 * (`ranIn`).
 */
type InitText = Pick<Printed<'system init'>, 'cwd' | 'model' | 'claude_code_version'> & { readonly ranIn?: string };

/**
 * A `status` line as a capture keeps it: the mode it names, and nothing else a reader does not read.
 * @param ranIn The mode the line named.
 */
export const statusLineText = (ranIn: string) => JSON.stringify({ type: 'system', subtype: 'status', permissionMode: ranIn });

/** An `init` line as a capture keeps it, off what a reader reads of it: the mode under Claude Code's own key. */
export const initLineText = ({ ranIn, ...read }: InitText) =>
  JSON.stringify({ type: 'system', subtype: 'init', ...read, permissionMode: ranIn });

const decodeEvent = Schema.decodeUnknownOption(Events);

/**
 * What one `stream_event`'s event says of the text being written, as a follow reads it (`PartialMark`): a message begun, a piece of
 * the text block at its index, a block written whole. The event is decoded by the schemas a `stream_event` line's is (`Events`), so
 * the same reading serves a line decoded from a kept stdout (`claudePartials`) and an event handed by the Agent SDK as it comes
 * (`attached-follow.ts`).
 *
 * @param event The `stream_event`'s event, unchecked.
 * @returns nothing for anything else — a piece of a tool call's input among them, so a partial never carries unvalidated input —
 *   and for an event that does not decode
 */
export const partialMarksOf = (event: unknown) =>
  Option.match(decodeEvent(event), {
    onNone: () => [],
    onSome: Events.match({
      message_start: (e) => [{ begun: e.message.id }],
      content_block_stop: (e) => [{ stopped: e.index }],
      content_block_delta: (e) => (Deltas.guards.text_delta(e.delta) ? [{ index: e.index, text: e.delta.text }] : []),
    }),
  });
