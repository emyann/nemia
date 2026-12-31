/**
 * What the api answers a refusal with: Kubernetes' `meta/v1` `Status`, one class for each reason, each at its status; the lists of
 * refusals an object's verbs and a definition's answer with; and the query every list of the `Api` takes. Shared by every group
 * (`api.ts`, `run-api.ts`, `card-api.ts`, …).
 *
 * A departure from Kubernetes: `metadata` is left out, and `details` carries Nemia's own `users`, `exposed`, `state` and
 * `remedies`, the ways out of the refusal, which its `message` then leaves out.
 * A second: a cause about a line of a file carries its `line` and `column`, which Kubernetes' `StatusCause` has no field for, and what
 * the reader suggests there, a `fix` to write or a `hint` in words.
 */
import { Effect, Schema } from 'effect';
import { DRY_RUN_ALL } from './commands-flags.ts';
import { API_VERSION } from './meta.ts';
import { RefusalRemedy } from './remedy.ts';
import { GONE_STATES } from './product-state.ts';
import { CAUSE_CODES, KINDS, type StatusReason, STATUS_REASONS } from './words.ts';

/** One thing that made a refusal, as Kubernetes' `StatusCause`: a code, the field it is about and the words. */
export const StatusCause = Schema.Struct({
  reason: Schema.Literals(CAUSE_CODES).annotate({
    description:
      "What this cause is, as a code: one of Kubernetes' cause types (FieldValueInvalid, …) or one of Nemia's, where those cannot tell two refusals apart.",
  }),
  field: Schema.optionalKey(
    Schema.String.annotate({
      description: 'The key it is about, as payload.spec.nodes, query.limit or steps[<name>].<key>; absent where none is.',
    }),
  ),
  message: Schema.optionalKey(Schema.String.annotate({ description: 'What this cause says, where it has words of its own.' })),
  line: Schema.optionalKey(
    Schema.Int.check(Schema.isGreaterThanOrEqualTo(1)).annotate({
      description: 'The line of the file the cause is about, counted from 1, where it is about a line of one.',
    }),
  ),
  column: Schema.optionalKey(
    Schema.Int.check(Schema.isGreaterThanOrEqualTo(1)).annotate({
      description: 'The column on that line where the word, value or key it is about starts, counted from 1.',
    }),
  ),
  fix: Schema.optionalKey(
    Schema.String.annotate({
      description:
        'What to write in place of the word that starts at column on line, up to the next space, colon, comma or bracket; absent where no one word is sure.',
    }),
  ),
  hint: Schema.optionalKey(
    Schema.String.annotate({
      description: 'What the file may have meant, as a short question, where the fix is not sure; never beside a fix.',
    }),
  ),
}).annotate({
  description: 'One thing that made a refusal: a code, the key it is about, the words, where it sits in a file and what to write there.',
});
export type StatusCause = typeof StatusCause.Type;

/** What a refusal is about, as Kubernetes' `StatusDetails`, and Nemia's four keys. */
export const StatusDetails = Schema.Struct({
  kind: Schema.optionalKey(
    Schema.Literals(KINDS).annotate({ description: 'The kind of the object the refusal is about, where it has one.' }),
  ),
  name: Schema.optionalKey(Schema.String.annotate({ description: 'The name of the object the refusal is about, where it has one.' })),
  causes: Schema.optionalKey(
    Schema.Array(StatusCause).annotate({
      description: 'What made it refused, one cause each; the first is the one a caller switches on.',
    }),
  ),
  users: Schema.optionalKey(
    Schema.Array(Schema.String).annotate({
      description: 'Nemia: what holds the thing a 409 refuses, by name; absent where the package does not name them.',
    }),
  ),
  exposed: Schema.optionalKey(
    Schema.Boolean.annotate({
      description:
        'Nemia: whether the store is marked exposed, reached beyond this machine (WF_EXPOSED); false where it is served on this machine alone, where nemia open signs a browser in.',
    }),
  ),
  state: Schema.optionalKey(
    Schema.Literals(GONE_STATES).annotate({
      description:
        'Nemia: why the bytes of a file a 410 refuses are gone: removed, Nemia removed them; lost, they went missing and Nemia did not remove them.',
    }),
  ),
  remedies: Schema.optionalKey(
    Schema.Array(RefusalRemedy).annotate({
      description:
        'Nemia: the ways out, the recommended one first; empty or absent where none is known as data, the message then saying what to do.',
    }),
  ),
}).annotate({
  description: 'What a refusal is about: the object, what made it refused, what holds it, is exposed or was removed, and the ways out.',
});
export type StatusDetails = typeof StatusDetails.Type;

/** What a refusal's message says. */
const MESSAGE_SAYS = 'What went wrong. The ways out are in details.remedies; where there are none, these words say what to do too.';

/**
 * The fields every refusal has, with the ones that are constant for its class built by default, so `new NotFound({ message })` is the
 * whole Status. `reason` and `code` are the class's own literals.
 *
 * @param code The HTTP status the class answers.
 * @param reasons The reasons the class answers with, the first its default.
 */
const statusOf = <const R extends readonly [StatusReason, ...StatusReason[]]>(code: number, reasons: R) =>
  ({
    kind: Schema.Literal('Status')
      .annotate({ description: 'Always Status: this answer is a refusal, as Kubernetes names it.' })
      .pipe(Schema.withConstructorDefault(Effect.succeed('Status' as const))),
    apiVersion: Schema.Literal(API_VERSION)
      .annotate({ description: `The version the refusal is served under, ${API_VERSION}.` })
      .pipe(Schema.withConstructorDefault(Effect.succeed(API_VERSION))),
    status: Schema.Literal('Failure')
      .annotate({ description: 'Always Failure: a refusal never succeeded.' })
      .pipe(Schema.withConstructorDefault(Effect.succeed('Failure' as const))),
    code: Schema.Literal(code)
      .annotate({ description: 'The HTTP status of the answer.' })
      .pipe(Schema.withConstructorDefault(Effect.succeed(code))),
    reason: Schema.Literals(reasons)
      .annotate({ description: "Why, as a closed word, in Kubernetes' StatusReason words." })
      .pipe(Schema.withConstructorDefault(Effect.succeed(reasons[0]))),
    message: Schema.String.annotate({ description: MESSAGE_SAYS }),
    details: Schema.optionalKey(StatusDetails).annotate({
      description: 'What the refusal is about and what made it, where it says more than its message.',
    }),
  }) as const;

/** The Status as a client reads it where it does not know the class: any reason at any status. */
export class Status extends Schema.Class<Status>('Status')({
  kind: Schema.Literal('Status'),
  apiVersion: Schema.Literal(API_VERSION),
  status: Schema.Literal('Failure'),
  code: Schema.Number.annotate({ description: 'The HTTP status of the answer.' }),
  reason: Schema.Literals(STATUS_REASONS).annotate({ description: 'Why, as a closed word, one for each class of refusal.' }),
  message: Schema.String.annotate({ description: MESSAGE_SAYS }),
  details: Schema.optionalKey(StatusDetails).annotate({
    description: 'What the refusal is about and what made it, where it says more than its message.',
  }),
}) {}

/** Nothing by that name, or not in that namespace: a 404. */
export class NotFound extends Schema.Class<NotFound>('NotFound')(statusOf(404, ['NotFound']), { httpApiStatus: 404 }) {}

/** The thing is held by something else, named in `details.users` where the package names them: a 409. */
export class Conflict extends Schema.Class<Conflict>('Conflict')(statusOf(409, ['Conflict', 'AlreadyExists']), { httpApiStatus: 409 }) {}

/**
 * A request the package refuses as it is said — a label query, a limit, a token, a name: a 422. A write of a definition refused where it
 * is sent carries the cause `ChangeInLibrary`, `ChangeInFactory` or `ChangeInRepository` (`WRITE_WAY_CAUSES`), how the definition
 * changes instead; a
 * workflow's write refused for some of its steps names them, one cause each (`steps[<name>]`, then `.<key>` where one key is at fault),
 * for the builder to mark.
 */
export class Invalid extends Schema.Class<Invalid>('Invalid')(statusOf(422, ['Invalid']), { httpApiStatus: 422 }) {}

/**
 * A caller the api knows, refused what it asks: an approval its standing does not reach, a proposal in another factory, a write
 * that grants more than the caller holds — a 403, with its cause (`PROPOSAL_REFUSALS`, `ACCESS_REFUSALS`); or a write the api's guard
 * refuses before its body is read, addressed to another host or made by a page on another site (`GUARD_REFUSALS`).
 */
export class Forbidden extends Schema.Class<Forbidden>('Forbidden')(statusOf(403, ['Forbidden']), { httpApiStatus: 403 }) {}

/**
 * A session token the api refuses — never minted, its session's try no longer live, or a standing token that has
 * expired: a 401, with its cause (`TOKEN_REFUSALS`) and whether the store is exposed (`details.exposed`).
 */
export class Unauthorized extends Schema.Class<Unauthorized>('Unauthorized')(statusOf(401, ['Unauthorized']), { httpApiStatus: 401 }) {}

/** A write the package let through and the disk then refused (a file that is a folder, one read-only): a 500, saying what failed. */
export class InternalError extends Schema.Class<InternalError>('InternalError')(statusOf(500, ['InternalError']), { httpApiStatus: 500 }) {}

/**
 * A request the api reads and refuses before the package is asked — a body that is no JSON, a name no run can have, a key its endpoint's
 * Schema does not decode: a 400, with the key refused (`FieldValueInvalid`, its `field` as `payload.spec.nodes` or `query.limit`) where
 * a decode refused one.
 */
export class BadRequest extends Schema.Class<BadRequest>('BadRequest')(statusOf(400, ['BadRequest']), { httpApiStatus: 400 }) {}

/** A read asked in a form the api does not answer it in, a watch asked as a `Table`: a 406. */
export class NotAcceptable extends Schema.Class<NotAcceptable>('NotAcceptable')(statusOf(406, ['NotAcceptable']), { httpApiStatus: 406 }) {}

/** A write whose body is not sent as `application/json`, which any page can send without the browser asking first: a 415. */
export class UnsupportedMediaType extends Schema.Class<UnsupportedMediaType>('UnsupportedMediaType')(
  statusOf(415, ['UnsupportedMediaType']),
  {
    httpApiStatus: 415,
  },
) {}

/**
 * A run's action the package began and something under it then failed — the engine, git, a harness that did not take the words: a 502,
 * naming the command that asks the same way, since asking again may work.
 */
export class WriteFailed extends Schema.Class<WriteFailed>('WriteFailed')(statusOf(502, ['WriteFailed']), { httpApiStatus: 502 }) {}

/** A run one of whose tasks does not read, so it is not judged: a 502, in the words the list says it with. */
export class Unjudged extends Schema.Class<Unjudged>('Unjudged')(statusOf(502, ['Unjudged']), { httpApiStatus: 502 }) {}

/**
 * A read of the package's the api made and that failed under it — a step's session output, its task's journal, its conversation, which
 * the engine or a harness could not read: a 502, naming the command that reads the same thing from the command line.
 */
export class ReadFailed extends Schema.Class<ReadFailed>('ReadFailed')(statusOf(502, ['ReadFailed']), { httpApiStatus: 502 }) {}

/** A body past the most its endpoint takes — a file past its cap — naming the cap and what to send instead: a 413. */
export class RequestEntityTooLarge extends Schema.Class<RequestEntityTooLarge>('RequestEntityTooLarge')(
  statusOf(413, ['RequestEntityTooLarge']),
  { httpApiStatus: 413 },
) {}

/**
 * A thing that was there and is gone, its record kept — a step's file Nemia removed, or one whose bytes went missing: a 410 that says which
 * (`details.state`), so a client tells it from one that never was (a 404).
 */
export class Gone extends Schema.Class<Gone>('Gone')(statusOf(410, ['Gone']), { httpApiStatus: 410 }) {}

/**
 * One label query, or several given again, OR'd.
 *
 * @param description What the key it is the value of selects.
 */
const labelQuery = (description: string) =>
  Schema.optionalKey(Schema.Union([Schema.String, Schema.Array(Schema.String)]).annotate({ description }));

/** `?dryRun=All`: the request previews itself, every stage run but the write (Kubernetes' `dryRun`). */
export const dryRunQuery = Schema.optionalKey(
  Schema.Literal(DRY_RUN_ALL).annotate({ description: 'All previews the call: nothing is written, and the answer is the plan.' }),
);

/**
 * The query of a list: `limit` (a whole number from 1), `continue` (the token the page before answered), `labelSelector`, and `selector`,
 * its retired spelling, read the same. Each kept as the text it was sent as, so a wrong one is refused in the package's words, a 422.
 * And `watch`: `watch=true` asks for the list as a stream of watch events (`watchEventOf`), which the api answers before this
 * definition is reached, so a list's answer here is always a page. And `resourceVersion`, beside `watch=true`: a watch of a list of a
 * watched kind starts at that keyspace revision (410 where compaction removed it, 400 past the head or for no version); the Event lists
 * start at a byte of the feed; the runs list takes none yet and refuses one.
 */
export const listQuery = {
  limit: Schema.optionalKey(Schema.String.annotate({ description: 'The most items a page holds, a whole number from 1.' })),
  continue: Schema.optionalKey(
    Schema.String.annotate({ description: 'The token the page before answered, to read the page after it; absent, the first page.' }),
  ),
  labelSelector: labelQuery(
    'A label query, or several given again, that keeps the objects whose labels match any of them; absent, every object.',
  ),
  selector: labelQuery('The retired spelling of labelSelector, read the same.'),
  watch: Schema.optionalKey(
    Schema.String.annotate({ description: 'true asks for the list as a stream of watch events instead of a page.' }),
  ),
  resourceVersion: Schema.optionalKey(
    Schema.String.annotate({
      description:
        "With watch=true, the resourceVersion of the last event or bookmark a reader was sent, or of a page's metadata, to resume the stream from: a keyspace revision for a watched kind (410 once compacted, 400 past the head), a byte of the feed for the Event lists; the runs list refuses one.",
    }),
  ),
};

/**
 * What every verb of an object's group refuses with: a request its reader refuses before the package is asked (400), nothing by that
 * name (404), a thing held by something else (409) and a request the package refuses as it is said (422).
 */
export const objectErrors = [BadRequest, NotFound, Conflict, Invalid];

/** What a definition's verbs refuse with: an object's refusals, and a write the disk failed. */
export const definitionErrors = [...objectErrors, InternalError];
