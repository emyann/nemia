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
import type { UncheckedReason } from '../../contracts/unchecked.contract.ts';

const Rest = [Schema.Record(Schema.String, Schema.Unknown)] as const;

const Strings = Schema.mutable(Schema.Array(Schema.String));

const McpServerSchema = Schema.Union([
  Schema.Struct({
    type: Schema.optionalKey(Schema.Literal('stdio')),
    command: Schema.String,
    args: Schema.optionalKey(Strings),
    env: Schema.optionalKey(Schema.Record(Schema.String, Schema.String)),
    /** Each variable's secret, by its name, never a value (`LocalMcpServer.secretEnv`). */
    secretEnv: Schema.optionalKey(Schema.Record(Schema.String, Schema.String)),
  }),
  Schema.Struct({
    type: Schema.Literals(['http', 'sse']),
    url: Schema.String,
    headers: Schema.optionalKey(Schema.Record(Schema.String, Schema.String)),
    /** Each header's secret, by its name, never a value (`RemoteMcpServer.secretHeaders`). */
    secretHeaders: Schema.optionalKey(Schema.Record(Schema.String, Schema.String)),
    /** An OAuth client's facts, never its secret, which Claude Code reads from its own store (`RemoteMcpServer`). */
    oauth: Schema.optionalKey(Schema.Struct({ clientId: Schema.String, callbackPort: Schema.optionalKey(Schema.Number) })),
  }),
]);

const ClaudeFlagsSchema = Schema.StructWithRest(
  Schema.Struct({
    appendSystemPromptFile: Schema.optionalKey(Schema.String),
    systemPromptFile: Schema.optionalKey(Schema.String),
    pluginDir: Schema.optionalKey(Strings),
    settings: Schema.optionalKey(Schema.String),
    remoteControl: Schema.optionalKey(Schema.Union([Schema.Literal(true), Schema.String])),
    codeMode: Schema.optionalKey(Schema.Literal(true)),
  }),
  [Schema.Record(Schema.String, Schema.Union([Schema.String, Schema.Finite, Schema.Literal(true), Strings]))],
);

/** `HarnessArgs`, by type: the values `argsRefusalOf` judged when the task was filed. */
const harnessArgs = {
  model: Schema.optionalKey(Schema.String),
  permissionMode: Schema.optionalKey(Schema.String),
  worktree: Schema.optionalKey(Schema.Union([Schema.String, Schema.Boolean])),
  tools: Schema.optionalKey(Strings),
  disallowedTools: Schema.optionalKey(Strings),
  allowedTools: Schema.optionalKey(Strings),
  effort: Schema.optionalKey(Schema.String),
  mcp: Schema.optionalKey(Schema.Record(Schema.String, McpServerSchema)),
  harnessFolder: Schema.optionalKey(Schema.String),
  contextTokens: Schema.optionalKey(Schema.Finite),
  budgetUsd: Schema.optionalKey(Schema.Finite),
  claude: Schema.optionalKey(ClaudeFlagsSchema),
  codex: Schema.optionalKey(Schema.StructWithRest(Schema.Struct({ trustFrom: Schema.optionalKey(Schema.String) }), Rest)),
  command: Schema.optionalKey(Strings),
  env: Schema.optionalKey(Schema.Record(Schema.String, Schema.String)),
  secretEnv: Schema.optionalKey(Schema.Record(Schema.String, Schema.String)),
  niceness: Schema.optionalKey(Schema.Finite),
  terminationMessagePath: Schema.optionalKey(Schema.String),
  mounts: Schema.optionalKey(
    Schema.mutable(
      Schema.Array(
        Schema.Struct({
          path: Schema.String,
          readOnly: Schema.Boolean,
          ruled: Schema.optionalKey(Schema.Literal(true)),
          backendOnly: Schema.optionalKey(Schema.Literal(true)),
          from: Schema.optionalKey(Schema.String),
        }),
      ),
    ),
  ),
  callAdmission: Schema.optionalKey(Schema.Struct({ command: Strings, tools: Strings })),
  mayAsk: Schema.optionalKey(Schema.Boolean),
  enabledSkills: Schema.optionalKey(Schema.Union([Strings, Schema.Literal('default')])),
  pictures: Schema.optionalKey(
    Schema.mutable(
      Schema.Array(
        Schema.Struct({ path: Schema.String, mediaType: Schema.Literals(['image/png', 'image/jpeg', 'image/gif', 'image/webp']) }),
      ),
    ),
  ),
};

/**
 * `FORMER_ARGS`: a former harness argument that Claude Code's flag of the same key replaces, which `upgrade` moves into `config.claude`.
 * `TAKEN_ARGS`: `background`, and those that chose servers of a checkout's `.mcp.json`, which `upgrade` drops.
 */
const formerArgs = {
  remoteControl: Schema.optionalKey(Schema.Boolean),
  background: Schema.optionalKey(Schema.Boolean),
  projectMcp: Schema.optionalKey(Strings),
  projectMcpFrom: Schema.optionalKey(Schema.String),
  checkoutMcp: Schema.optionalKey(Strings),
};

export const HarnessArgsSchema = Schema.StructWithRest(Schema.Struct({ ...harnessArgs, ...formerArgs }), Rest);

export const UsageSchema = Schema.StructWithRest(
  Schema.Struct({
    responses: Schema.optionalKey(Schema.Finite),
    /** `responses` by its former name, which `upgrade` reads by today's. */
    turns: Schema.optionalKey(Schema.Finite),
    toolCalls: Schema.optionalKey(Schema.Finite),
    inputTokens: Schema.optionalKey(Schema.Finite),
    cacheReadTokens: Schema.optionalKey(Schema.Finite),
    cacheWriteTokens: Schema.optionalKey(Schema.Finite),
    uncachedTokens: Schema.optionalKey(Schema.Finite),
    peakContextTokens: Schema.optionalKey(Schema.Finite),
    firstContextTokens: Schema.optionalKey(Schema.Finite),
    firstCacheWriteTokens: Schema.optionalKey(Schema.Finite),
    compactions: Schema.optionalKey(Schema.Finite),
    outputTokens: Schema.optionalKey(Schema.Finite),
    costUsd: Schema.optionalKey(Schema.Finite),
    apiMs: Schema.optionalKey(Schema.Finite),
    toolMs: Schema.optionalKey(Schema.Finite),
    unpricedModel: Schema.optionalKey(Schema.Literal(true)),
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
  limits: Schema.optionalKey(Schema.Struct({ memory: Schema.optionalKey(Schema.String) })),
  requests: Schema.optionalKey(Schema.Struct({ memory: Schema.optionalKey(Schema.String) })),
});

/** A whole number of bytes, from nothing. */
const Bytes = Schema.Natural;

/** Why a pass left a queued task waiting (`AdmissionWait`, `contracts/admission.contract.ts`): its pool's slot, or the machine's memory. */
export const AdmissionWaitSchema = Schema.Union([
  Schema.Struct({ for: Schema.Literal('slot'), pool: Schema.String, ceiling: Schema.Int }),
  Schema.Struct({ for: Schema.Literal('memory'), needBytes: Bytes, roomBytes: Bytes, keptBytes: Schema.optionalKey(Bytes) }),
  Schema.Struct({ for: Schema.Literal('unschedulable') }),
]);

/** What a task's cgroup said of its memory as an attempt ended (`MemoryUse`, `domain.ts`). */
export const MemoryUseSchema = Schema.Struct({
  limitBytes: Schema.Finite,
  peakBytes: Schema.optionalKey(Schema.Finite),
  oomKills: Schema.Finite,
  oom: Schema.optionalKey(Schema.Finite),
  inUsePeakBytes: Schema.optionalKey(Schema.Finite),
});

/**
 * A filing: one an older runtime wrote may carry its harness's arguments beside its own fields, which `upgrade` lifts into `config`.
 * A store that keeps bodies holds its brief in parts (`briefParts`) and its schema an end is held to as a body
 * (`closeoutSchemaBody`), each where the field it stands for was.
 */
const Filed = event('filed', {
  ...harnessArgs,
  ...formerArgs,
  brief: Schema.optionalKey(Schema.String),
  briefParts: Schema.optionalKey(BriefPartsSchema),
  closeoutSchemaBody: Schema.optionalKey(BodyRefSchema),
  cwd: Schema.String,
  harness: Schema.optionalKey(Schema.String),
  deadlineSeconds: Schema.optionalKey(Schema.Finite),
  resumeFrom: Schema.optionalKey(Schema.String),
  config: Schema.optionalKey(HarnessArgsSchema),
  closeoutSchema: Schema.optionalKey(Schema.Record(Schema.String, Schema.Unknown)),
  queued: Schema.optionalKey(Schema.Boolean),
  priority: Schema.optionalKey(Schema.NullOr(Schema.Finite)),
  holdOpen: Schema.optionalKey(Schema.Literal(true)),
  restartPolicy: Schema.optionalKey(Schema.Literal('Always')),
  labels: Schema.optionalKey(Schema.Record(Schema.String, Schema.String)),
  traceparent: Schema.optionalKey(Schema.String),
  resources: Schema.optionalKey(ResourcesSchema),
  network: Schema.optionalKey(Schema.Literals(['open', 'none'])),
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

/** Why nobody judged a refused call, each word of `UncheckedReason`: a word its contract gains and this list lacks fails the typecheck. */
export const UNCHECKED_REASONS = Object.keys({
  NoCheckInSession: true,
  NoVerdict: true,
  NobodyToAsk: true,
  Unknown: true,
} satisfies Record<UncheckedReason, true>) as UncheckedReason[];

/** The fields of a refused call (`Denial`, `state.ts`), as a journal, an end and a kept output hold them. */
export const DenialFields = {
  tool: Schema.String,
  what: Schema.optionalKey(Schema.String),
  command: Schema.optionalKey(Schema.String),
  unchecked: Schema.optionalKey(Schema.Literals(UNCHECKED_REASONS)),
};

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
  calling: Schema.optionalKey(Schema.Struct({ tool: Schema.String, since: Schema.String })),
});

/** What the workload said as an attempt ended, if anything: carried by the end and by the attempt it settles, never read. */
export const SaidAtEnd = { closeout: Schema.optionalKey(Schema.Unknown) };

const Ended = event('ended', {
  attempt: Schema.Finite,
  sessionId: Schema.String,
  observed: Schema.Literals(['succeeded', 'failed', 'stopped', 'done']),
  reason: Schema.Literals(['harness', 'lost', 'unstartable', 'operator', 'deadline', 'budget', ...FORMER_REASONS]),
  nativeId: Schema.optionalKey(Schema.String),
  ...SaidAtEnd,
  closedOut: Schema.optionalKey(Schema.Boolean),
  stated: Schema.optionalKey(Schema.Boolean),
  former: Schema.optionalKey(Schema.Literals(FORMER_REASONS)),
  usage: Schema.optionalKey(UsageSchema),
  exitCode: Schema.optionalKey(Schema.Finite),
  terminationMessage: Schema.optionalKey(Schema.String),
  memory: Schema.optionalKey(MemoryUseSchema),
  denials: Schema.optionalKey(Schema.mutable(Schema.Array(Schema.Struct(DenialFields)))),
  skills: Schema.optionalKey(Schema.mutable(Schema.Array(Schema.String))),
  files: Schema.optionalKey(Schema.mutable(Schema.Array(Schema.String))),
  ranOn: Schema.optionalKey(Schema.String),
  ranIn: Schema.optionalKey(Schema.String),
  limit: Schema.optionalKey(Schema.String),
  parked: Schema.optionalKey(ParkedSchema),
  error: Schema.optionalKey(Schema.String),
  mono: Schema.optionalKey(MonotonicSchema),
});

/**
 * A person's answer: one an older runtime wrote may carry `budgetUsd` beside `config`, which `upgrade` moves under it, and carries no
 * `priority`, its turn then going at its filing's. A store that keeps bodies may hold its text as a body (`textBody`).
 */
const Input = event('input', {
  text: Schema.optionalKey(Schema.String),
  textBody: Schema.optionalKey(BodyRefSchema),
  config: Schema.optionalKey(HarnessArgsSchema),
  priority: Schema.optionalKey(Schema.Int),
  budgetUsd: Schema.optionalKey(Schema.Finite),
});

/** Every event a runtime has written, in the shape it was written in. */
export const StoredEventSchema = Schema.Union([
  Filed,
  event('starting', {
    attempt: Schema.Finite,
    resumeFrom: Schema.optionalKey(Schema.String),
    nudge: Schema.optionalKey(Schema.String),
    nudgeBody: Schema.optionalKey(BodyRefSchema),
    mono: Schema.optionalKey(MonotonicSchema),
    resources: Schema.optionalKey(ResourcesSchema),
  }),
  event('spawned', { attempt: Schema.Finite, error: Schema.optionalKey(Schema.String), mono: Schema.optionalKey(MonotonicSchema) }),
  Ended,
  event('measured', { attempt: Schema.Finite, usage: UsageSchema }),
  event('exited', { attempt: Schema.Finite, exitCode: Schema.Finite }),
  event('counted', { attempt: Schema.Finite, usage: UsageSchema }),
  event('denied', {
    attempt: Schema.Finite,
    ...DenialFields,
  }),
  event('image', {
    attempt: Schema.Finite,
    image: Schema.optionalKey(Schema.String),
    harnessVersion: Schema.optionalKey(Schema.String),
    ranIn: Schema.optionalKey(Schema.String),
  }),
  event('gap', { attempt: Schema.Finite, mono: Schema.optionalKey(MonotonicSchema) }),
  event('process', { attempt: Schema.Finite, pid: Schema.optionalKey(Schema.Finite) }),
  event('held', { attempt: Schema.Finite, mono: Schema.optionalKey(MonotonicSchema) }),
  event('released', { attempt: Schema.Finite, mono: Schema.optionalKey(MonotonicSchema) }),
  event('stop-requested', {}),
  event('said', {
    attempt: Schema.Finite,
    text: Schema.String,
    after: Schema.optionalKey(
      Schema.NullOr(Schema.Struct({ kind: Schema.Literals(['text', 'thinking', 'tool_use', 'tool_result', 'system']), id: Schema.String })),
    ),
    ahead: Schema.optionalKey(Schema.Literal(true)),
    by: Schema.optionalKey(Schema.String),
    actor: Schema.optionalKey(Schema.Record(Schema.String, Schema.String)),
  }),
  Input,
  event('closed', {}),
  event('admitted', {}),
  event('waits', { wait: Schema.optionalKey(AdmissionWaitSchema) }),
  event('settled', {
    outcome: Schema.Literals(['succeeded', 'failed', 'stopped']),
    note: Schema.optionalKey(Schema.String),
    nativeId: Schema.optionalKey(Schema.String),
  }),
  event('records-let-go', {}),
]);

/** An event as it was written, a former shape included: what `upgrade` takes. */
export type StoredEvent = typeof StoredEventSchema.Type;

/** The kinds of event a runtime has written. */
export const EVENT_KINDS: readonly string[] = StoredEventSchema.members.map((m) => m.schema.fields.kind.literal);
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
