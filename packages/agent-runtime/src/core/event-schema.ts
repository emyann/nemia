/**
 * What a journal holds, as a schema: every event a runtime has ever written, read back from whatever store holds it
 * (`Journal.layer`), before `upgrade` rewrites a former shape in today's.
 *
 * Each event keeps the keys it does not name (`Schema.StructWithRest`): a journal is never rewritten, and a key written by
 * another version of the runtime — `maxAttempts` and `resume` on an old filing, a harness argument beside
 * `config` — is `upgrade`'s to move or the fold's to leave unread. The rest's `unknown` is also what holds each struct to
 * the hand-written `Event` in `domain.ts`: a field of `Event` a struct forgot is read as `unknown`, which no field's type
 * takes, so `tsc` refuses the assignment in `journal.ts`.
 *
 * The harness's arguments are checked for their types only. What a filing may carry is `argsRefusalOf`'s at the door;
 * a journal holds what a door let through when it was written, a former argument included (`FORMER_ARGS`), which `upgrade`
 * moves.
 */
import { Result, Schema, SchemaIssue } from 'effect';
import { quote } from './quote.ts';
import { refusedIn, type RefusedPlace } from './refused.ts';

const Rest = [Schema.Record(Schema.String, Schema.Unknown)] as const;

const Strings = Schema.mutable(Schema.Array(Schema.String));

const McpServerSchema = Schema.Union([
  Schema.Struct({
    type: Schema.optional(Schema.Literal('stdio')),
    command: Schema.String,
    args: Schema.optional(Strings),
    env: Schema.optional(Schema.Record(Schema.String, Schema.String)),
  }),
  Schema.Struct({
    type: Schema.Literals(['http', 'sse']),
    url: Schema.String,
    headers: Schema.optional(Schema.Record(Schema.String, Schema.String)),
    /** An OAuth client's facts, never its secret, which Claude Code reads from its own store (`RemoteMcpServer`). */
    oauth: Schema.optional(Schema.Struct({ clientId: Schema.String, callbackPort: Schema.optional(Schema.Number) })),
  }),
]);

const ClaudeFlagsSchema = Schema.StructWithRest(
  Schema.Struct({
    appendSystemPromptFile: Schema.optional(Schema.String),
    systemPromptFile: Schema.optional(Schema.String),
    pluginDir: Schema.optional(Strings),
    settings: Schema.optional(Schema.String),
    remoteControl: Schema.optional(Schema.Union([Schema.Literal(true), Schema.String])),
    codeMode: Schema.optional(Schema.Literal(true)),
  }),
  [Schema.Record(Schema.String, Schema.Union([Schema.String, Schema.Finite, Schema.Literal(true), Strings]))],
);

/** `HarnessArgs`, by type: the values `argsRefusalOf` judged when the task was filed. */
const harnessArgs = {
  model: Schema.optional(Schema.String),
  permissionMode: Schema.optional(Schema.String),
  worktree: Schema.optional(Schema.Union([Schema.String, Schema.Boolean])),
  tools: Schema.optional(Strings),
  disallowedTools: Schema.optional(Strings),
  allowedTools: Schema.optional(Strings),
  effort: Schema.optional(Schema.String),
  mcp: Schema.optional(Schema.Record(Schema.String, McpServerSchema)),
  projectMcp: Schema.optional(Strings),
  projectMcpFrom: Schema.optional(Schema.String),
  harnessFolder: Schema.optional(Schema.String),
  contextTokens: Schema.optional(Schema.Finite),
  background: Schema.optional(Schema.Boolean),
  budgetUsd: Schema.optional(Schema.Finite),
  claude: Schema.optional(ClaudeFlagsSchema),
  codex: Schema.optional(Schema.StructWithRest(Schema.Struct({ trustFrom: Schema.optional(Schema.String) }), Rest)),
  command: Schema.optional(Strings),
  env: Schema.optional(Schema.Record(Schema.String, Schema.String)),
  niceness: Schema.optional(Schema.Finite),
  terminationMessagePath: Schema.optional(Schema.String),
  mounts: Schema.optional(
    Schema.mutable(
      Schema.Array(Schema.Struct({ path: Schema.String, readOnly: Schema.Boolean, ruled: Schema.optional(Schema.Literal(true)) })),
    ),
  ),
  callAdmission: Schema.optional(Schema.Struct({ command: Strings, tools: Strings })),
  mayAsk: Schema.optional(Schema.Boolean),
  enabledSkills: Schema.optional(Schema.Union([Strings, Schema.Literal('default')])),
  pictures: Schema.optional(
    Schema.mutable(
      Schema.Array(
        Schema.Struct({ path: Schema.String, mediaType: Schema.Literals(['image/png', 'image/jpeg', 'image/gif', 'image/webp']) }),
      ),
    ),
  ),
};

/**
 * `FORMER_ARGS`: a former harness argument that Claude Code's flag of the same key replaces, which `upgrade` moves into `config.claude`.
 * `RENAMED_ARGS`: a harness argument by the name it was filed under before it took today's, which `upgrade` reads by its new one.
 */
const formerArgs = { remoteControl: Schema.optional(Schema.Boolean), checkoutMcp: Schema.optional(Strings) };

export const HarnessArgsSchema = Schema.StructWithRest(Schema.Struct({ ...harnessArgs, ...formerArgs }), Rest);

export const UsageSchema = Schema.StructWithRest(
  Schema.Struct({
    responses: Schema.optional(Schema.Finite),
    /** `responses` by its former name, which `upgrade` reads by today's. */
    turns: Schema.optional(Schema.Finite),
    toolCalls: Schema.optional(Schema.Finite),
    inputTokens: Schema.optional(Schema.Finite),
    cacheReadTokens: Schema.optional(Schema.Finite),
    cacheWriteTokens: Schema.optional(Schema.Finite),
    uncachedTokens: Schema.optional(Schema.Finite),
    peakContextTokens: Schema.optional(Schema.Finite),
    firstContextTokens: Schema.optional(Schema.Finite),
    firstCacheWriteTokens: Schema.optional(Schema.Finite),
    compactions: Schema.optional(Schema.Finite),
    outputTokens: Schema.optional(Schema.Finite),
    costUsd: Schema.optional(Schema.Finite),
    apiMs: Schema.optional(Schema.Finite),
    toolMs: Schema.optional(Schema.Finite),
    unpricedModel: Schema.optional(Schema.Literal(true)),
  }),
  Rest,
);

/**
 * A body kept once in the store's body store, by the sha256 of its UTF-8 in lowercase hex: what an entry holds in place of a long
 * text (`core/engine/bodies.ts`), and `Journal.layer` reads back.
 */
const BodyRefSchema = Schema.String.check(Schema.isPattern(/^[0-9a-f]{64}$/));

/** A brief in parts as a store holds it: each part its text, or a body named by its reference. */
const BriefPartsSchema = Schema.mutable(Schema.Array(Schema.Union([Schema.String, Schema.Struct({ body: BodyRefSchema })])));

const event = <const K extends string, const F extends Schema.Struct.Fields>(kind: K, fields: F) =>
  Schema.StructWithRest(Schema.Struct({ kind: Schema.Literal(kind), at: Schema.String, ...fields }), Rest);

/** What a task asks of its host's resources (`TaskResources`, `domain.ts`): a memory limit and request, each a quantity `file` read. */
export const ResourcesSchema = Schema.Struct({
  limits: Schema.optional(Schema.Struct({ memory: Schema.optional(Schema.String) })),
  requests: Schema.optional(Schema.Struct({ memory: Schema.optional(Schema.String) })),
});

/** A whole number of bytes, from nothing. */
const Bytes = Schema.Natural;

/** Why a pass left a queued task waiting (`AdmissionWait`, `contracts/admission.contract.ts`): its pool's slot, or the machine's memory. */
export const AdmissionWaitSchema = Schema.Union([
  Schema.Struct({ for: Schema.Literal('slot'), pool: Schema.String, ceiling: Schema.Int }),
  Schema.Struct({ for: Schema.Literal('memory'), needBytes: Bytes, roomBytes: Bytes, keptBytes: Schema.optional(Bytes) }),
  Schema.Struct({ for: Schema.Literal('unschedulable') }),
]);

/** What a task's cgroup said of its memory as an attempt ended (`MemoryUse`, `domain.ts`). */
export const MemoryUseSchema = Schema.Struct({
  limitBytes: Schema.Finite,
  peakBytes: Schema.optional(Schema.Finite),
  oomKills: Schema.Finite,
  oom: Schema.optional(Schema.Finite),
});

/**
 * A filing: one an older runtime wrote may carry its harness's arguments beside its own fields, which `upgrade` lifts into `config`.
 * A store that keeps bodies holds its brief in parts (`briefParts`) and its schema an end is held to as a body
 * (`closeoutSchemaBody`), each where the field it stands for was.
 */
const Filed = event('filed', {
  ...harnessArgs,
  ...formerArgs,
  brief: Schema.optional(Schema.String),
  briefParts: Schema.optional(BriefPartsSchema),
  closeoutSchemaBody: Schema.optional(BodyRefSchema),
  cwd: Schema.String,
  harness: Schema.optional(Schema.String),
  deadlineSeconds: Schema.optional(Schema.Finite),
  resumeFrom: Schema.optional(Schema.String),
  config: Schema.optional(HarnessArgsSchema),
  closeoutSchema: Schema.optional(Schema.Record(Schema.String, Schema.Unknown)),
  queued: Schema.optional(Schema.Boolean),
  priority: Schema.optional(Schema.NullOr(Schema.Finite)),
  holdOpen: Schema.optional(Schema.Literal(true)),
  restartPolicy: Schema.optional(Schema.Literal('Always')),
  labels: Schema.optional(Schema.Record(Schema.String, Schema.String)),
  traceparent: Schema.optional(Schema.String),
  resources: Schema.optional(ResourcesSchema),
});

/** A moment on the monotonic clock, as the engine stamps an attempt's start, spawn and end, and a gap (`Monotonic`, `core/clock.ts`). */
const MonotonicSchema = Schema.Struct({ boot: Schema.String, ms: Schema.Finite });

/**
 * The reasons an older runtime gave an end that today's are no word for, each an end that runtime judged by itself when the
 * harness ended with no statement: `upgrade` reads it as the harness's end with `closedOut: false`, keeping the reason it was
 * written with as the end's `former`.
 */
export const FORMER_REASONS = ['unsigned'] as const;

/** A reason an older runtime gave an end, kept on the end it reads as (`FORMER_REASONS`). */
export type FormerReason = (typeof FORMER_REASONS)[number];

/**
 * An end as any runtime wrote one: `budget` is the reason an older runtime's journal gives a session its harness ended at a
 * spend cap, read as `harness` with `limit: 'budget'`, `done` the word an older runtime recorded an end the harness
 * vouched for with, read as `succeeded`, a former reason (`FORMER_REASONS`) the harness's end with no statement, and
 * `closedOut` given by its former name (`upgrade`, each).
 */
/**
 * A job parked under a sessions' drain, and the call it cut, where it cut one (`Parked`, `domain.ts`): carried by its end and its
 * attempt.
 */
export const ParkedSchema = Schema.Struct({
  calling: Schema.optional(Schema.Struct({ tool: Schema.String, since: Schema.String })),
});

/** What the workload said as an attempt ended, if anything: carried by the end and by the attempt it settles, never read. */
export const SaidAtEnd = { closeout: Schema.optional(Schema.Unknown) };

const Ended = event('ended', {
  attempt: Schema.Finite,
  sessionId: Schema.String,
  observed: Schema.Literals(['succeeded', 'failed', 'stopped', 'done']),
  reason: Schema.Literals(['harness', 'lost', 'unstartable', 'operator', 'deadline', 'budget', ...FORMER_REASONS]),
  nativeId: Schema.optional(Schema.String),
  ...SaidAtEnd,
  closedOut: Schema.optional(Schema.Boolean),
  stated: Schema.optional(Schema.Boolean),
  former: Schema.optional(Schema.Literals(FORMER_REASONS)),
  usage: Schema.optional(UsageSchema),
  exitCode: Schema.optional(Schema.Finite),
  terminationMessage: Schema.optional(Schema.String),
  memory: Schema.optional(MemoryUseSchema),
  denials: Schema.optional(
    Schema.mutable(
      Schema.Array(Schema.Struct({ tool: Schema.String, what: Schema.optional(Schema.String), command: Schema.optional(Schema.String) })),
    ),
  ),
  skills: Schema.optional(Schema.mutable(Schema.Array(Schema.String))),
  files: Schema.optional(Schema.mutable(Schema.Array(Schema.String))),
  ranOn: Schema.optional(Schema.String),
  ranIn: Schema.optional(Schema.String),
  limit: Schema.optional(Schema.String),
  parked: Schema.optional(ParkedSchema),
  error: Schema.optional(Schema.String),
  mono: Schema.optional(MonotonicSchema),
});

/**
 * A person's answer: one an older runtime wrote may carry `budgetUsd` beside `config`, which `upgrade` moves under it, and carries no
 * `priority`, its turn then going at its filing's. A store that keeps bodies may hold its text as a body (`textBody`).
 */
const Input = event('input', {
  text: Schema.optional(Schema.String),
  textBody: Schema.optional(BodyRefSchema),
  config: Schema.optional(HarnessArgsSchema),
  priority: Schema.optional(Schema.Int),
  budgetUsd: Schema.optional(Schema.Finite),
});

/** Every event a runtime has written, in the shape it was written in. */
export const StoredEventSchema = Schema.Union([
  Filed,
  event('starting', {
    attempt: Schema.Finite,
    resumeFrom: Schema.optional(Schema.String),
    nudge: Schema.optional(Schema.String),
    nudgeBody: Schema.optional(BodyRefSchema),
    mono: Schema.optional(MonotonicSchema),
    resources: Schema.optional(ResourcesSchema),
  }),
  event('spawned', { attempt: Schema.Finite, error: Schema.optional(Schema.String), mono: Schema.optional(MonotonicSchema) }),
  Ended,
  event('measured', { attempt: Schema.Finite, usage: UsageSchema }),
  event('exited', { attempt: Schema.Finite, exitCode: Schema.Finite }),
  event('counted', { attempt: Schema.Finite, usage: UsageSchema }),
  event('denied', {
    attempt: Schema.Finite,
    tool: Schema.String,
    what: Schema.optional(Schema.String),
    command: Schema.optional(Schema.String),
  }),
  event('image', {
    attempt: Schema.Finite,
    image: Schema.optional(Schema.String),
    harnessVersion: Schema.optional(Schema.String),
    ranIn: Schema.optional(Schema.String),
  }),
  event('gap', { attempt: Schema.Finite, mono: Schema.optional(MonotonicSchema) }),
  event('process', { attempt: Schema.Finite, pid: Schema.optional(Schema.Finite) }),
  event('held', { attempt: Schema.Finite, mono: Schema.optional(MonotonicSchema) }),
  event('released', { attempt: Schema.Finite, mono: Schema.optional(MonotonicSchema) }),
  event('stop-requested', {}),
  event('said', {
    attempt: Schema.Finite,
    text: Schema.String,
    after: Schema.optional(
      Schema.NullOr(Schema.Struct({ kind: Schema.Literals(['text', 'thinking', 'tool_use', 'tool_result', 'system']), id: Schema.String })),
    ),
  }),
  Input,
  event('closed', {}),
  event('admitted', {}),
  event('waits', { wait: Schema.optional(AdmissionWaitSchema) }),
  event('settled', {
    outcome: Schema.Literals(['succeeded', 'failed', 'stopped']),
    note: Schema.optional(Schema.String),
    nativeId: Schema.optional(Schema.String),
  }),
]);

/** An event as it was written, a former shape included: what `upgrade` takes. */
export type StoredEvent = typeof StoredEventSchema.Type;

/** The kinds of event a runtime has written. */
const EVENT_KINDS: readonly string[] = StoredEventSchema.members.map((m) => m.schema.fields.kind.literal);

/** A task's journal as a store holds it: its events, in order. */
export const StoredEventsSchema = Schema.Array(StoredEventSchema);

/** One entry of the store's feed as a store holds it: which task an event happened to. */
export const StoredFeedEntrySchema = Schema.StructWithRest(Schema.Struct({ taskId: Schema.String, event: StoredEventSchema }), Rest);

const fieldOf = (value: unknown, key: PropertyKey) =>
  typeof value === 'object' && value !== null && key in value ? (value as Record<PropertyKey, unknown>)[key] : undefined;

/**
 * The tag of a catch-all member beside a tagged union: a string that is none of `known`'s discriminants, so a value that names one of
 * them is decoded by that member or refused, never taken by the catch-all. Effect has no "string except these" schema, and a union
 * keeps a member with no literal tag as a fallback, so the catch-all keeps this filter; its list is `known`'s own.
 * Spread `known`'s members beside the catch-all (`Schema.Union([...known.members, catchAll])`): a union nested in another refuses a
 * value as a whole, never by the field of it that is wrong.
 * @param known The tagged union (`Schema.toTaggedUnion`) whose tags the catch-all must not take.
 * @param refused What a value whose tag `tag` is one of `known`'s was expected to hold, in its holder's words (`the fields of a text
 * block`): the refusal's `expected`, said after the holder.
 */
export const noneOf = (known: { readonly discriminants: ReadonlyArray<PropertyKey> }, refused: (tag: string) => string) =>
  Schema.String.check(
    Schema.makeFilter(
      (tag: string, _ast, options) =>
        !known.discriminants.includes(tag) || new SchemaIssue.InvalidValue({ expected: refused(tag) }, tag, options),
    ),
  );

/** `value` as JSON, cut to its first 60 characters and marked `…` where it was cut. */
const shown = (value: unknown) => quote(JSON.stringify(value) ?? 'undefined');

const refusedPlace = (schema: Schema.Decoder<unknown>, value: unknown) => {
  const decoded = Schema.decodeUnknownResult(schema)(value, { reportInput: true });
  return Result.isFailure(decoded) ? refusedIn(decoded.failure.issue)[0] : undefined;
};

const wordsOf = (place: RefusedPlace, holder: string) =>
  place._tag === 'MissingKey' ? 'is missing' : `is ${shown(place.input)}, where ${place.message ?? `${holder} ${place.expected}`}`;

/**
 * The first thing `schema` refuses in `value`: where, and what is there instead of what it expected, said as what `holder` holds
 * there (`the runtime writes`, the default, for a journal). It decodes `value` itself, keeping the value it refused (`reportInput`),
 * and reads the refusal by its `_tag` (`refusedIn`): a missing key `is missing`; anything else is the value found there, quoted as
 * JSON to at most 60 characters, a cut marked `…`, then the message the schema declared or the type it expected.
 * @param schema The schema `value` is read by.
 * @param value The value the schema refuses.
 * @param holder What the value's writer is said as, in the words of what it holds there.
 */
export const firstRefusal = (schema: Schema.Decoder<unknown>, value: unknown, holder = 'the runtime writes') => {
  const place = refusedPlace(schema, value);
  return place === undefined ? { path: [], words: `is not what ${holder}` } : { path: place.path, words: wordsOf(place, holder) };
};

const fieldNamed = (path: readonly PropertyKey[]) => (path.length ? `\`${path.map(String).join('.')}\`` : 'shape');

/**
 * Why one entry a store gave back is no event this runtime reads, as a sentence that says what to do: `where` the entry is, and the
 * first field of it that is wrong. `entry` is a task's event, or a feed entry when `feed` is set; a line the store could not parse is
 * given as its text.
 * @param where Where the entry is, the first words of the sentence.
 * @param entry The entry as the store gave it back, or the text of a line it could not parse.
 * @param schema The schema the entry is read by: an event's, or a feed entry's when `feed` is set.
 * @param feed Whether the entry is a feed entry rather than a task's event.
 */
export const entryWords = (where: string, entry: unknown, schema: Schema.Decoder<unknown>, feed: boolean) => {
  const place = refusedPlace(schema, entry);
  if (place === undefined) return `${where} is not what the runtime writes.`;
  const { path } = place;
  const words = wordsOf(place, 'the runtime writes');
  const kind = fieldOf(feed ? fieldOf(entry, 'event') : entry, 'kind');
  const what =
    typeof entry === 'string'
      ? `is no JSON object, as a write cut short leaves a line: it reads ${shown(entry)}`
      : feed && path[0] !== 'event'
        ? `is no feed entry: its ${fieldNamed(path.slice(0, 1))} ${words}`
        : typeof kind !== 'string' || !EVENT_KINDS.includes(kind)
          ? `is no event this runtime writes (its kind is ${JSON.stringify(kind) ?? 'missing'}; the kinds are ${EVENT_KINDS.join(', ')})`
          : `is a \`${kind}\` event, and its ${fieldNamed(path.slice(feed ? 1 : 0))} ${words}`;
  return `${where} ${what}. A journal is written by the runtime alone, and never edited: if a person or another program wrote this entry, take it out; if a newer runtime did, read this store with that runtime.`;
};
