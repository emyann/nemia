/**
 * Every refusal the api answers, as `objects`' error classes, each carrying its own status (`httpApiStatus`): the one map from a refusal
 * to what the api answers (`refusedAs`), read by the `Api`'s handlers (`answered`, `answeredWrite`) and by Hono's routes still beside it
 * (`answerError`, app.ts) alike. The orchestrator's refusals by their tag, each as the class of the same name through one table
 * (`REASON_CLASSES`) with its
 * `details` as given — `NotFound` a 404, `AlreadyExists` and `Conflict` a 409, `Invalid` a 422, `Forbidden` a 403 — the api's own
 * session-token refusal (`Unauthorized`, caller/caller.ts) a
 * 401, and an error of `objects`' a handler throws as it is. No status is written here: each is the class's own (`statusOf`).
 *
 * And what a handler reads its request's services through (`ServedNow`), and the place a namespace names (`answeredIn`).
 */
import { Context, Effect, Schema } from 'effect';
import type { Context as HonoContext } from 'hono';
import { HttpEffect, HttpServerResponse } from 'effect/http';
import { isRefusal, type Refusal as OrchestratorRefusal } from 'agent-orchestrator';
import {
  BadRequest,
  Conflict,
  InternalError,
  Forbidden,
  Gone,
  Invalid,
  NotAcceptable,
  NotFound,
  ReadFailed,
  RequestEntityTooLarge,
  Status,
  Unauthorized,
  type StatusDetails,
  type StatusReason,
  type TokenRefusal,
  Unjudged,
  UnsupportedMediaType,
  WriteFailed,
} from 'objects';
import { TaggedError } from 'effect/Data';
import type { Served } from '../layer.ts';

/** The services of the request a handler answers, built by `served` in the mount that hands the request on (serve.ts). */
export class ServedNow extends Context.Service<ServedNow, Served>()('api/objects/ServedNow') {}

/** Every error class the api answers with, each its status declared on it. */
const API_ERRORS = [
  BadRequest,
  NotFound,
  NotAcceptable,
  Conflict,
  Invalid,
  Forbidden,
  Unauthorized,
  UnsupportedMediaType,
  InternalError,
  WriteFailed,
  Unjudged,
  ReadFailed,
  RequestEntityTooLarge,
  Gone,
] as const;

/** One of the classes the api answers with. */
type ApiErrorClass = (typeof API_ERRORS)[number];

/** An error the api answers with, its status its class's. */
export type ApiError = InstanceType<ApiErrorClass>;

/** The class `err` is of, among those the api answers with. */
const classOf = (err: unknown) => API_ERRORS.find((kind) => err instanceof kind);

/**
 * A request whose token the api refuses, with the reason where it presented one, and whether the store is marked exposed (`exposed`),
 * so the board's token page says what to do on a store served on this machine alone: the api's 401 (`objects`' `Unauthorized`). The
 * caller's face names it `Unauthorized`; it lives here so that the answer of an error and the gate that throws it need not import
 * each other.
 */
export class TokenRefused extends TaggedError('Unauthorized')<{
  readonly message: string;
  readonly reason?: TokenRefusal;
  readonly exposed?: boolean;
}> {
  readonly exitCode = 2;
}

/**
 * The details a refused token carries: its reason as the one cause, and whether the store is exposed, each where it is known.
 * @param err The token's refusal.
 */
const tokenDetails = (err: TokenRefused) =>
  err.reason === undefined && err.exposed === undefined
    ? {}
    : {
        details: {
          ...(err.reason === undefined ? {} : { causes: [{ reason: err.reason }] }),
          ...(err.exposed === undefined ? {} : { exposed: err.exposed }),
        },
      };

/**
 * `err` as the error the api answers it with, or none where it is no refusal: an error of `objects`' as it is; the orchestrator's refusal
 * by its tag, as the class of the same name; the api's own refusal of a session token as `Unauthorized`.
 * @param err What was thrown, of any type.
 */
export const refusedAs = (err: unknown) => {
  if (classOf(err) !== undefined) return err as ApiError;
  if (err instanceof TokenRefused) return new Unauthorized({ message: err.message, ...tokenDetails(err) });
  if (!isRefusal(err)) return undefined;
  return classed(err._tag, err);
};

/**
 * What `error` answers in its body: the Status its fields make.
 * @param error The api's error.
 */
export const bodyOf = (error: ApiError) =>
  Object.fromEntries(Object.entries(error)) satisfies Record<string, unknown> as Record<string, unknown>;

/**
 * The Status `error` makes, as a watch's ERROR carries it: the fields its answer's body has.
 * @param error The api's error.
 */
export const statusOfRefused = (error: ApiError) => new Status(error);

/**
 * The response a Hono route answers `error` with: its Status, at its class's status.
 * @param c The route's context.
 * @param error The api's error, as refusedAs answers it.
 */
export const answeredWith = (c: HonoContext, error: ApiError) => c.json(bodyOf(error), statusOf(error) as 400);

/** The status `kind` answers with: its `httpApiStatus`, which every class of `objects`' declares. */
const statusOfClass = (kind: ApiErrorClass) => {
  const status: unknown = Schema.resolveAnnotations(kind)?.httpApiStatus;
  if (typeof status !== 'number') throw new Error(`${kind.name} declares no httpApiStatus: give it one in objects' api-errors.ts.`);
  return status;
};

/**
 * The status `error` answers with: its class's.
 * @param error The api's error, as refusedAs answers it.
 */
export const statusOf = (error: ApiError) => {
  const kind = classOf(error);
  if (kind === undefined) throw new Error('statusOf was handed no error of the api: hand it what refusedAs answers.');
  return statusOfClass(kind);
};

/** The reasons the api's own readers refuse with, before the package is asked. */
export type ReaderReason = Extract<
  StatusReason,
  'BadRequest' | 'NotFound' | 'Conflict' | 'AlreadyExists' | 'Invalid' | 'NotAcceptable' | 'ReadFailed'
>;

/**
 * One of the api's own refusals, said by a reader before the package is asked: its reason (the class's, `REASON_CLASSES`), its words
 * and what to do next, and the `details` of Kubernetes' Status where it has them — the causes at the request's fields, the kind and the
 * name of the object it is about.
 */
export type Refusal = { reason: ReaderReason; message: string; details?: StatusDetails };

/** The class that answers each reason of an api's own refusal and each tag of the orchestrator's, so a refusal is keyed by its
 * reason, never by a status two reasons share. */
const REASON_CLASSES = {
  BadRequest,
  NotFound,
  Conflict,
  AlreadyExists: Conflict,
  Invalid,
  NotAcceptable,
  ReadFailed,
  Forbidden,
} as const satisfies Record<ReaderReason | OrchestratorRefusal['_tag'], ApiErrorClass>;

/**
 * The class of `REASON_CLASSES` that answers `reason`, made of `body`: an `AlreadyExists` is a `Conflict` class at 409 carrying
 * that reason.
 * @param reason The refusal's reason, or the orchestrator's tag.
 * @param body The refusal's words and its `details`, passed through as given.
 */
const classed = (reason: keyof typeof REASON_CLASSES, body: { readonly message: string; readonly details?: StatusDetails }) => {
  const fields = { message: body.message, ...(body.details ? { details: body.details } : {}) };
  if (reason === 'AlreadyExists') return new Conflict({ ...fields, reason });
  const kind = REASON_CLASSES[reason] as typeof NotFound;
  return new kind(fields) satisfies ApiError;
};

/**
 * One of the api's own refusals (`Refusal`) as the class among `kinds` — the errors its endpoint declares — that answers its reason,
 * carrying that reason: an `AlreadyExists` is a `Conflict` class at 409 and says so. One whose class `kinds` does not hold is a fault of
 * the reader's, thrown as such.
 * @param kinds The error classes the endpoint declares.
 * @param refusal The refusal: its reason, its words and its details.
 */
export const declaredAs = <K extends Exclude<ApiErrorClass, typeof Gone>>(kinds: readonly K[], refusal: Refusal) => {
  const { reason, message, details } = refusal;
  const kind = kinds.find((k) => k === REASON_CLASSES[reason]);
  if (kind === undefined)
    throw new Error(
      `A refusal of reason ${reason} reached an endpoint that declares none (${message}): declare its class on the endpoint.`,
    );
  return classed(reason, { message, ...(details ? { details } : {}) }) as InstanceType<K>;
};

/**
 * The errors a write of the api's own readers refuses with (`Refusal`), as a card's and a definition's endpoints declare them.
 */
const READER_ERRORS = [BadRequest, NotFound, Conflict, Invalid] as const;

/**
 * One of the api's own `Refusal`s as the `Api`'s error of its reason: `BadRequest`, `NotFound`, `Conflict` (or `AlreadyExists`), `Invalid`.
 * @param refusal The api's own refusal, its reason and its words.
 */
export const readerRefused = (refusal: Refusal) => declaredAs(READER_ERRORS, refusal) satisfies ApiError;

/**
 * `work` over the request's services, failing with the error the api answers a refusal with (`refusedAs`), dying with anything else, a
 * 500; or, where `failed`, a failure that is an `Error` and no refusal — the disk refusing a file the package let through —
 * `InternalError`, a 500
 * in its own words.
 */
const answering =
  (failed: boolean) =>
  <A, E extends ApiError = never>(work: (s: Served) => Promise<A>) =>
    Effect.gen(function* () {
      const s = yield* ServedNow;
      return yield* Effect.tryPromise({ try: () => work(s), catch: (err) => err }).pipe(
        Effect.catch((err) => {
          const refused = refusedAs(err);
          if (refused) return Effect.fail(refused as E);
          return failed && err instanceof Error ? Effect.fail(new InternalError({ message: err.message }) as E) : Effect.die(err);
        }),
      );
    });

/**
 * `work` over the request's services, a refusal answered as the api answers it, anything else a 500 with no body. Its error channel is the
 * errors its endpoint declares, which the call's expected type gives (`E`): each is a class of the `Api` whose status is its own.
 */
export const answered = answering(false);

/** `answered` for a write that touches the disk: an `Error` that is no refusal answers `InternalError`, a 500 in its own words. */
export const answeredWrite = answering(true);

/**
 * `work` over the request's services placed in the factory `namespace` names and on the repository its `?repo=` names (`Served.placedIn`):
 * `default` your library, and the repository a `?repo=` names. What a handler of a namespaced kind runs on that is answered in its
 * namespace's place.
 * @param namespace The namespace the request names, which names its factory.
 * @param work The handler's body, given the services placed in that factory.
 */
export const answeredIn = <A, E extends ApiError = never>(namespace: string, work: (s: Served) => Promise<A>) =>
  answered<A, E>(async (s) => work({ ...s, ...(await s.placedIn(namespace)) }));

/**
 * `answeredIn` for a write that touches the disk (`answeredWrite`).
 * @param namespace The namespace the request names, which names its factory.
 * @param work The handler's body, given the services placed in that factory.
 */
export const answeredWriteIn = <A, E extends ApiError = never>(namespace: string, work: (s: Served) => Promise<A>) =>
  answeredWrite<A, E>(async (s) => work({ ...s, ...(await s.placedIn(namespace)) }));

/**
 * The answer of a start that made the run `id` given its address, `Location: /api/runs/<id>`, where the run object is read whatever
 * namespace the start placed it in: set on the response as it is sent, by the handler that started it.
 * @param id The run's id.
 */
export const locatedAt = (id: string) =>
  HttpEffect.appendPreResponseHandler((_request, response) =>
    Effect.succeed(HttpServerResponse.setHeader(response, 'Location', `/api/runs/${encodeURIComponent(id)}`)),
  );

/**
 * `work`, a failure that is no refusal answered as `app.onError` answers one on a Hono route (`answerError`, app.ts): said on stderr, and a
 * 500 in its own words, a Status — a start that git or the place refused before anything was written, which the queue tries again.
 * What a start answers where the `Api` has no error for it; a refusal is thrown on, for `answered` to answer.
 * @param work The handler's body, given the request's services.
 */
export const orFailed =
  <A>(work: (s: Served) => Promise<A>) =>
  async (s: Served) => {
    try {
      return await work(s);
    } catch (err) {
      if (refusedAs(err) !== undefined || !(err instanceof Error)) throw err;
      console.error(err);
      return HttpServerResponse.jsonUnsafe(bodyOf(new InternalError({ message: err.message })), { status: 500 });
    }
  };
