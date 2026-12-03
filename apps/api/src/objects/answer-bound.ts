/**
 * The bound on every answer a read of the `Api` builds: no request makes the daemon encode an answer it cannot hold. HttpApi encodes a
 * handler's success inside the endpoint's own effect (`HttpApiBuilder`'s route of it), after the handler and before any middleware
 * sees a response, so the bound is measured on the success value itself, by its handler (`readHandled`), before it is encoded: its JSON's
 * length counted as `JSON.stringify` would write it, the string never built, the walk stopped as soon as it is past (`jsonLengthPast`).
 * An answer past the bound dies of `AnswerPastBound`, which the mount answers as a 422 naming the read's narrowing keys (`READS`), so a
 * client is told how to ask a smaller answer rather than handed a larger one. The bound is the app's (`AnswerBound`, `ANSWER_MOST` by
 * default, layer.ts), so a test shortens it.
 *
 * And the judgement of an agent's call, run where the endpoint a request reaches is first known (`floorHandled`): before every endpoint's
 * handler, writes included, the roles bound to the caller (a call the person keeps is refused unless one grants it, at every access
 * mode), then the floor (the level, the gate rule and a standing token's narrowing), refused 403.
 */
import { Cause, Effect, Exit, Schema } from 'effect';
import { HttpServerRequest, HttpServerResponse } from 'effect/http';
import { HttpApiBuilder } from 'effect/http-api';
import {
  accessModeOf,
  agentFloor,
  boundGrantsFor,
  callVerdictOf,
  grantOf,
  heldBy,
  requestClassOf,
  tokenGrantsFor,
  ungrantedRecorded,
  type GrantAnswer,
} from 'agent-orchestrator';
import { Api, type ApiGetName, Failed, Forbidden, READS, type RoleRef } from 'objects';
import {
  floorEntryOf,
  floorWords,
  grantCallerOf,
  grantRequestOf,
  heldUnnamedWords,
  tokenUngrantedWords,
  ungrantedWords,
} from '../caller/index.ts';
import { answered, type ApiError, bodyOf, ServedNow, statusOf } from './refused.ts';

/** The JSON length of `text` as a JSON string: its quotes, and each character as `JSON.stringify` escapes it. */
const stringLength = (text: string) => {
  let length = 2;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code === 0x22 || code === 0x5c || code === 0x08 || code === 0x0c || code === 0x0a || code === 0x0d || code === 0x09) length += 2;
    else if (code < 0x20) length += 6;
    else if (code >= 0xd800 && code <= 0xdbff) {
      const next = text.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        length += 2;
        i++;
      } else length += 6;
    } else if (code >= 0xdc00 && code <= 0xdfff) length += 6;
    else length += 1;
  }
  return length;
};

/** Whether `value` is one `JSON.stringify` leaves out of an object, and writes `null` for in an array. */
const unwritten = (value: unknown) => value === undefined || typeof value === 'function' || typeof value === 'symbol';

/** `value` as `JSON.stringify` writes it under `key`: what its `toJSON` answers, a boxed primitive unboxed. */
const asWritten = (key: string, value: unknown) => {
  const told =
    typeof value === 'object' && value !== null && typeof (value as { toJSON?: unknown }).toJSON === 'function'
      ? (value as { toJSON: (key: string) => unknown }).toJSON(key)
      : value;
  return told instanceof Number || told instanceof String || told instanceof Boolean ? told.valueOf() : told;
};

/** The JSON length of a value that holds no other: `null`, a boolean, a number (`null` where it is not finite), a string. */
const scalarLength = (value: unknown) => {
  if (typeof value === 'string') return stringLength(value);
  if (typeof value === 'number') return Number.isFinite(value) ? String(value).length : 4;
  if (typeof value === 'bigint') throw new TypeError('Do not know how to serialize a BigInt');
  return value === false ? 5 : 4;
};

/** A walk of a value's JSON, its length so far in `total`, stopped once it is past `most`. */
type Walk = { total: number; readonly most: number };

/** Adds the JSON length of `raw`, read under `key`, to the walk; whether it is past its most. */
const walked = (walk: Walk, key: string, raw: unknown) => {
  const value = asWritten(key, raw);
  if (typeof value !== 'object' || value === null) walk.total += scalarLength(value);
  else if (Array.isArray(value)) return itemsWalked(walk, value);
  else return keysWalked(walk, value);
  return walk.total > walk.most;
};

/** Adds the JSON length of the array `items` to the walk, each item in turn; whether it is past its most. */
const itemsWalked = (walk: Walk, items: readonly unknown[]) => {
  walk.total += 2 + Math.max(0, items.length - 1);
  for (const [i, item] of items.entries()) {
    if (walk.total > walk.most) return true;
    if (unwritten(item)) walk.total += 4;
    else if (walked(walk, String(i), item)) return true;
  }
  return walk.total > walk.most;
};

/** Adds the JSON length of the object `value` to the walk, each key it writes in turn; whether it is past its most. */
const keysWalked = (walk: Walk, value: object) => {
  walk.total += 2;
  let written = 0;
  for (const [name, item] of Object.entries(value)) {
    if (walk.total > walk.most) return true;
    if (unwritten(item)) continue;
    walk.total += stringLength(name) + 1 + (written++ === 0 ? 0 : 1);
    if (walked(walk, name, item)) return true;
  }
  return walk.total > walk.most;
};

/**
 * The length of `value`'s JSON as `JSON.stringify(value)` writes it — strings escaped, a key whose value is `undefined`, a function or a
 * symbol left out, such a value in an array written `null`, a value's `toJSON` respected — counted without building the string, and
 * stopped as soon as it is past `most`: the exact length where it is at most `most`, and a length past `most` (where the walk stopped,
 * the rest unread) where it is not. 0 for a value `JSON.stringify` writes nothing of. Pure.
 * @param value The value whose JSON is measured.
 * @param most The length, in characters, past which the walk stops.
 */
export const jsonLengthPast = (value: unknown, most: number) => {
  if (unwritten(value)) return 0;
  const walk: Walk = { total: 0, most };
  walked(walk, '', value);
  return walk.total;
};

/**
 * An answer past the bound, as a defect of the endpoint's effect: the mount answers it 422 with its `message` (`answerRefused`, serve.ts).
 * A defect rather than a failure, since no endpoint declares it and HttpApi would answer an undeclared failure a 500.
 */
export class AnswerPastBound extends Error {
  readonly endpoint: ApiGetName;
  constructor(endpoint: ApiGetName, most: number) {
    const { shape, narrow = [] } = READS[endpoint];
    const keys = narrow.map((key) => `\`${key}\``).join(', ');
    const how =
      narrow.length === 0
        ? 'it takes no key that narrows it: read its parts by their own endpoints'
        : shape === 'page'
          ? `ask it again with a smaller \`limit\`, reading on with the \`continue\` it answers, or narrowed by ${keys}`
          : `ask it again for less of it, by ${keys}`;
    super(`The answer to ${endpoint} is longer than the api answers (${most} characters of JSON): ${how}.`);
    this.name = 'AnswerPastBound';
    this.endpoint = endpoint;
  }
}

/** The success Schemas of the GET endpoint `endpoint` of `objects`' `Api`; none where it has no such endpoint. */
const successesOf = (endpoint: ApiGetName) => {
  const [group = '', name = ''] = endpoint.split('.');
  const groups = Api.groups as Readonly<
    Record<string, { readonly endpoints: Readonly<Record<string, { readonly success: ReadonlySet<Schema.Top> }>> }>
  >;
  return [...(groups[group]?.endpoints[name]?.success ?? [])];
};

/**
 * `answer` as the first of `schemas` that encodes it writes it, every key its Schema does not declare left out, as HttpApi will send it:
 * a list's items without their files' content (`LISTED_WITHOUT`); `answer` itself where none encodes it.
 */
const asSent = (schemas: readonly Schema.Top[], answer: unknown) => {
  for (const schema of schemas) {
    const sent = Schema.encodeUnknownExit(schema as Schema.Codec<unknown, unknown>)(answer);
    if (Exit.isSuccess(sent)) return sent.value;
  }
  return answer;
};

/**
 * `handler`, the handler of the GET endpoint `endpoint`, its success measured against the app's bound (`Served.answerMost`) before HttpApi
 * encodes it: past it, a defect of `AnswerPastBound`, answered 422. A list's page (`READS`' `page`) is measured as its endpoint's success
 * Schema writes it, which leaves its items' files' content out, so a page is not refused for what it never sends. A read of bytes or a
 * stream (`READS`' `bytes`, `stream`), and a response the handler built itself, are answered as they are. Every GET handler of the
 * `Api` is given through it by its group (`readsBounded`), which `test/bounded.test.ts` holds.
 * @param endpoint The GET endpoint, by its group and name.
 * @param handler The endpoint's handler.
 */
const readHandled = <Args extends ReadonlyArray<unknown>, A, E, R>(
  endpoint: ApiGetName,
  handler: (...args: Args) => Effect.Effect<A, E, R>,
) =>
  ((...args) => {
    const { shape } = READS[endpoint];
    if (shape === 'bytes' || shape === 'stream') return handler(...args);
    return Effect.gen(function* () {
      const answer = yield* handler(...args);
      if (HttpServerResponse.isHttpServerResponse(answer)) return answer;
      const { answerMost } = yield* ServedNow;
      const measured = shape === 'page' ? asSent(successesOf(endpoint), answer) : answer;
      if (jsonLengthPast(measured, answerMost) > answerMost) return yield* Effect.die(new AnswerPastBound(endpoint, answerMost));
      return answer;
    });
  }) satisfies (...args: Args) => Effect.Effect<A, E, R | ServedNow>;

/** The handlers of a group as `readsBounded` hands them on: their `handle` is all it changes. */
type Handling = {
  readonly handle: (name: string, handler: (...args: never[]) => Effect.Effect<unknown, unknown, unknown>, options?: unknown) => unknown;
};

/** The method of the endpoint `name` of the group `group` of `objects`' `Api`, or undefined where it has no such endpoint. */
const methodOf = (group: string, name: string) =>
  (Api.groups as Readonly<Record<string, { readonly endpoints: Readonly<Record<string, { readonly method: string }>> }>>)[group]?.endpoints[
    name
  ]?.method;

/** Whether the endpoint `name` of the group `group` of `objects`' `Api` is a GET: a read, bounded. */
const isRead = (group: string, name: string) => methodOf(group, name) === 'GET';

/** `value` as a record of its keys, or none where it is no object. */
const partsOf = (value: unknown) => (typeof value === 'object' && value !== null ? (value as Readonly<Record<string, unknown>>) : {});

/** The answer of a call let through no judgement a factory at refuse could have refused: `Failed`, naming what did not read. */
const unjudged = (what: string) =>
  new Failed({
    error: `${what}, and a factory at refuse lets no call through unjudged: ask again, and if it fails again read the daemon's log (nemia logs).`,
  });

/** What `judged` is asked of: the roles' answer's inputs, the caller, and the served request that reads the store. */
type Asked = {
  readonly s: Effect.Success<typeof ServedNow>;
  readonly judged: NonNullable<ReturnType<typeof grantRequestOf>>;
  readonly who: Extract<ReturnType<typeof grantCallerOf>, { kind: 'subject' }>;
  readonly token: {
    readonly name: string;
    readonly agent: string;
    readonly factory: string | null;
    readonly roles: readonly RoleRef[];
  } | null;
};

/** The access modes of the factory the request acts in and of the caller's own, read together, as an exit. */
const modesRead = ({ s, judged, who }: Asked) =>
  Effect.tryPromise(() =>
    s.inRequest(
      Effect.all({
        request: accessModeOf(judged.request.factory),
        caller: judged.request.factory === who.factory ? Effect.succeed(undefined) : accessModeOf(who.factory),
      }),
    ),
  ).pipe(Effect.exit);

/**
 * What a call the roles did not grant becomes: the modes read, the verdict worked out (`callVerdictOf`), the call recorded, and a refusal
 * answered where a mode refuses. Failed where a mode does not read, or where a call to be refused cannot be recorded.
 * @param asked The call's request, caller and served request.
 * @param answer The roles' judgement of it.
 * @param route The method and path of the request, which a refusal names.
 * @param held Whether the person keeps the call (`heldBy`): refused at every mode where no role grants it.
 */
const ungrantedDecided = (asked: Asked, answer: GrantAnswer, route: Effect.Effect<string>, held: boolean) =>
  Effect.gen(function* () {
    const { s, judged, who, token } = asked;
    if (token !== null) {
      const verdict = callVerdictOf(answer, who, { request: 'record', caller: 'record' }, held, token.name);
      return verdict.kind === 'refused'
        ? new Forbidden({ reason: 'ungranted', error: tokenUngrantedWords(yield* route, judged.request, judged.command, token) })
        : undefined;
    }
    const modes = yield* modesRead(asked);
    if (Exit.isFailure(modes)) {
      if (Cause.hasInterrupts(modes.cause)) return undefined;
      yield* Effect.logWarning(
        `the call to ${judged.command} was not judged against the factories' access modes: ${Cause.pretty(modes.cause)}`,
      );
      return unjudged("a factory's access mode could not be read");
    }
    const decided = callVerdictOf(
      answer,
      who,
      { request: modes.value.request, caller: modes.value.caller ?? modes.value.request },
      held,
      null,
    );
    const recorded = yield* Effect.tryPromise(() => s.inRequest(ungrantedRecorded(who, judged.request, judged.command))).pipe(Effect.exit);
    if (Exit.isFailure(recorded)) {
      if (Cause.hasInterrupts(recorded.cause)) return undefined;
      yield* Effect.logWarning(`the call to ${judged.command} was not recorded as ungranted: ${Cause.pretty(recorded.cause)}`);
      return decided.kind === 'refused' ? unjudged('the call could not be recorded') : undefined;
    }
    if (decided.kind !== 'refused') return undefined;
    const at = decided.by === 'person' ? null : decided.by === 'request' ? judged.request.factory : who.factory;
    return new Forbidden({ reason: 'ungranted', error: ungrantedWords(yield* route, judged.request, judged.command, who, at) });
  });

/**
 * The judgement of the roles bound to the caller, for the endpoint `name` of the group `group` called with `args`: where the caller is an
 * agent, its request (`grantRequestOf`) read against the bindings that could hold it (`boundGrantsFor`, `grantOf`), what the call becomes
 * by the access modes of the factory the request acts in and of the caller's own (`accessModeOf`, `callVerdictOf`), and a call no role
 * grants recorded once (`ungrantedRecorded`), except under a standing token, which is judged by the roles it holds alone (`tokenGrantsFor`)
 * and refused at every mode, recorded nowhere (`callVerdictOf`). The roles are judged first and the modes read only for a call they do
 * not grant, so a granted call reads no mode. The person's calls read nothing. A call refused answers `Forbidden`, reason `ungranted`,
 * naming the factory that refuses and how to add the rule. Where a mode cannot be read, or the roles cannot be read while a factory is at
 * refuse, the call is answered `Failed`, never let through unjudged; at record whatever else fails here is logged and the handler runs
 * as it would have.
 * @param group The endpoint's group.
 * @param name The endpoint's name in its group.
 * @param args The handler's arguments: its path, query and payload.
 * @param route The method and path of the request, which a refusal names.
 * @param held Whether the person keeps the call (`heldBy`): refused unless a role grants it, at every mode, even where no row of the
 *   table of request attributes names its endpoint.
 * @returns The refusal to answer, or undefined where the handler runs.
 */
const grantJudged = (group: string, name: string, args: ReadonlyArray<unknown>, route: Effect.Effect<string>, held: boolean) =>
  Effect.gen(function* () {
    const s = yield* ServedNow;
    const { caller } = s;
    if (caller.kind !== 'agent') return undefined;
    const parts = partsOf(args[0]);
    const judged = grantRequestOf(`${group}.${name}`, parts.params, parts.query, caller);
    const who = grantCallerOf(caller);
    if (who.kind !== 'subject') return undefined;
    const token =
      caller.token && caller.roles
        ? { name: caller.token, agent: caller.agent, factory: caller.factory ?? null, roles: caller.roles }
        : null;
    if (judged === undefined) return held ? new Forbidden({ reason: 'ungranted', error: heldUnnamedWords(yield* route, who) }) : undefined;
    const asked = { s, judged, who, token } satisfies Asked;
    const answer = yield* Effect.tryPromise(() =>
      s.inRequest(
        Effect.map(token === null ? boundGrantsFor(judged.request.factory) : tokenGrantsFor(judged.request.factory, token), (bound) =>
          grantOf(judged.request, who, bound),
        ),
      ),
    ).pipe(Effect.exit);
    if (Exit.isFailure(answer)) {
      if (Cause.hasInterrupts(answer.cause)) return undefined;
      yield* Effect.logWarning(`the call to ${group}.${name} was not judged against the roles: ${Cause.pretty(answer.cause)}`);
      if (token !== null) return unjudged('the roles the token holds could not be read');
      const read = yield* modesRead(asked);
      const refusing = held || Exit.isFailure(read) || read.value.request === 'refuse' || read.value.caller === 'refuse';
      return refusing ? unjudged('the roles bound to the caller could not be read') : undefined;
    }
    return answer.value.decision === 'granted' ? undefined : yield* ungrantedDecided(asked, answer.value, route, held);
  });

/**
 * `handler`, the handler of the endpoint `name` of the group `group`, judged for a caller that is an agent: first by the roles bound to
 * it (`grantJudged`), which record, and refuse where a factory's access mode says so or where the person keeps the call (`heldBy`, the
 * command its endpoint serves read off the table, `floorEntryOf`); then by the floor (`agentFloor`, the package's): a request past it
 * answered 403, `Forbidden` with the floor's reason and words that name what the person does instead (`floorWords`), and the handler
 * never run. The person's calls are never judged: the handler runs as it is.
 * @param group The endpoint's group.
 * @param name The endpoint's name in its group.
 * @param handler The endpoint's handler.
 */
const floorHandled = <Args extends ReadonlyArray<unknown>, A, E, R>(
  group: string,
  name: string,
  handler: (...args: Args) => Effect.Effect<A, E, R>,
) =>
  ((...args) =>
    Effect.gen(function* () {
      const { caller } = yield* ServedNow;
      if (caller.kind !== 'agent') return yield* handler(...args);
      const request = yield* HttpServerRequest.HttpServerRequest;
      const method = methodOf(group, name) ?? 'POST';
      const route = `${method} ${new URL(request.url, 'http://api').pathname}`;
      const parts = partsOf(args[0]);
      const entry = floorEntryOf(`${group}.${name}`, { method, query: parts.query, payload: parts.payload });
      const held = heldBy(requestClassOf(entry, { method, query: parts.query, payload: parts.payload }));
      const refused = yield* grantJudged(group, name, args, Effect.succeed(route), held);
      if (refused !== undefined) return HttpServerResponse.jsonUnsafe(bodyOf(refused), { status: statusOf(refused) });
      const answer = yield* answered((s) =>
        s.inRequest(agentFloor(caller, entry, { method, group, params: parts.params, query: parts.query, payload: parts.payload })),
      );
      if (answer === undefined || answer.decision === 'allow') return yield* handler(...args);
      const namespace = partsOf(parts.params).namespace;
      const factory = typeof namespace === 'string' ? namespace : undefined;
      const floored = new Forbidden({ reason: answer.reason, error: floorWords(route, entry, caller, answer.reason, factory) });
      return HttpServerResponse.jsonUnsafe(bodyOf(floored), { status: statusOf(floored) });
    })) satisfies (
    ...args: Args
  ) => Effect.Effect<A | HttpServerResponse.HttpServerResponse, E | ApiError, R | ServedNow | HttpServerRequest.HttpServerRequest>;

/**
 * `handlers`, the handlers of the group `group`, with each endpoint's handler judged first by its roles and the floor of an agent's
 * call (`floorHandled`), and each GET endpoint's given through `readHandled` as it is registered: every other key as it is.
 */
const boundedHandlers = <H>(group: string, handlers: H) => {
  const target = handlers as H & Handling;
  const bounded: H = new Proxy(target, {
    get: (held, key, receiver) =>
      key !== 'handle'
        ? Reflect.get(held, key, receiver)
        : (name: string, handler: (...args: never[]) => Effect.Effect<unknown, unknown, unknown>, options?: unknown) => {
            const read = isRead(group, name) ? readHandled(`${group}.${name}` as ApiGetName, handler) : handler;
            held.handle(name, floorHandled(group, name, read), options);
            return bounded;
          },
  });
  return bounded;
};

/**
 * `HttpApiBuilder.group`, every endpoint's handler of the group judged first by its roles and the floor of an agent's call (`floorHandled`)
 * and every GET endpoint's given through `readHandled`, so no read the group serves answers past the app's bound: what every group of the
 * `Api` is built with (serve.ts' groups; `test/bounded.test.ts` names any read that answers past it).
 * @param api The Api the group is of.
 * @param group The group's name.
 * @param build What gives the group's handlers.
 */
export const readsBounded: typeof HttpApiBuilder.group = (api, group, build) =>
  HttpApiBuilder.group(api, group, (handlers) => build(boundedHandlers(group, handlers)));
