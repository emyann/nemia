/**
 * The bound on every answer a read of the `Api` builds: no request makes the daemon encode an answer it cannot hold. HttpApi encodes a
 * handler's success inside the endpoint's own effect (`HttpApiBuilder`'s route of it), after the handler and before any middleware
 * sees a response, so the bound is measured on the success value itself, by its handler (`readHandled`), before it is encoded: its JSON's
 * length counted as `JSON.stringify` would write it, the string never built, the walk stopped as soon as it is past (`jsonLengthPast`).
 * An answer past the bound dies of `AnswerPastBound`, which the mount answers as a 422 naming the read's narrowing keys (`READS`), so a
 * client is told how to ask a smaller answer rather than handed a larger one. The bound is the app's (`AnswerBound`, `ANSWER_MOST` by
 * default, layer.ts), so a test shortens it.
 *
 * And the judgement of a call, run where the endpoint a request reaches is first known (`roleHandled`): before every endpoint's
 * handler, writes included, the roles bound to the caller, which alone decide (a call the person keeps, and a session's write into a
 * factory other than its own, are refused unless one grants it, at every access mode), refused 403.
 */
import { Cause, Effect, Exit, Schema } from 'effect';
import { HttpServerRequest, HttpServerResponse } from 'effect/http';
import { HttpApiBuilder } from 'effect/http-api';
import { callerActingIn, callJudged, ungrantedRecorded, type CallJudged, type CallVerdict, type GrantCaller } from 'agent-orchestrator';
import { Api, type ApiGetName, InternalError, Forbidden, OWNER_USER, READS } from 'objects';
import {
  callKept,
  grantCallerOf,
  grantRequestOf,
  heldUnnamedWords,
  runFactoryOf,
  runNamedAlone,
  sessionBarredWords,
  userUngrantedWords,
  ungrantedWords,
} from '../caller/index.ts';
import { type ApiError, bodyOf, ServedNow, statusOf } from './refused.ts';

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
  /** Whether the read is a page of a list, which a smaller `limit` shortens. */
  readonly paged: boolean;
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
    this.paged = shape === 'page';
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
  new InternalError({
    message: `${what}, and a factory at refuse lets no call through unjudged: ask again, and if it fails again read the daemon's log (nemia logs).`,
  });

/** The refusal of a call no role grants, in `message`: `Forbidden`, its cause `Ungranted`. */
const ungranted = (message: string) => new Forbidden({ details: { causes: [{ reason: 'Ungranted' }] }, message });

/**
 * What a session's call no role grants becomes, once judged: recorded (`ungrantedRecorded`), then refused where its verdict says so, or let
 * through. A call to be refused that cannot be recorded is answered `Failed`; any other that cannot is logged and let through.
 * @param s The served request, whose store keeps the record.
 * @param judged The call's request and its command word.
 * @param who The session that called.
 * @param verdict What the call becomes (`callJudged`).
 * @param route The method and path of the request, which a refusal names.
 * @param refusing The factory at refuse among those a shared program serves, which refuses what it asks in none of them.
 */
const ungrantedAnswered = Effect.fnUntraced(function* (
  s: Effect.Success<typeof ServedNow>,
  judged: NonNullable<ReturnType<typeof grantRequestOf>>,
  who: Extract<GrantCaller, { readonly kind: 'subject' }>,
  verdict: CallVerdict,
  route: string,
  refusing: string | null,
) {
  const recorded = yield* Effect.tryPromise(() => s.inRequest(ungrantedRecorded(who, judged.request, judged.command))).pipe(Effect.exit);
  if (Exit.isFailure(recorded)) {
    if (Cause.hasInterrupts(recorded.cause)) return undefined;
    yield* Effect.logWarning(`the call to ${judged.command} was not recorded as ungranted: ${Cause.pretty(recorded.cause)}`);
    return verdict.kind === 'refused' ? unjudged('the call could not be recorded') : undefined;
  }
  if (verdict.kind !== 'refused') return undefined;
  const at = verdict.by === 'request' ? judged.request.factory : verdict.by === 'caller' ? (who.factory ?? refusing) : null;
  return ungranted(ungrantedWords(route, judged.request, judged.command, who, at, verdict.by === 'outside'));
});

/**
 * What a call that could not be judged becomes: nothing where it was interrupted, otherwise logged, and `Failed` where it does not go
 * through all the same.
 * @param call What the judgement could not read (`callJudged`).
 * @param endpoint The endpoint, as `group.name`, which the log names where the roles did not read.
 * @param command The command word that reaches it, which the log names where a mode did not.
 */
const unreadAnswered = Effect.fnUntraced(function* (
  call: Extract<CallJudged, { readonly kind: 'unread' }>,
  endpoint: string,
  command: string | null,
) {
  if (Cause.hasInterrupts(call.cause)) return undefined;
  const words =
    call.of === 'roles'
      ? `the call to ${endpoint} was not judged against the roles`
      : `the call to ${command} was not judged against the factories' access modes`;
  yield* Effect.logWarning(`${words}: ${Cause.pretty(call.cause)}`);
  return call.through ? undefined : unjudged(call.what);
});

/**
 * What a request asks of the roles, and who asks it: its request for the endpoint `name` of the group `group` called with `args`
 * (`grantRequestOf`, a run named alone read in its own factory, `runFactoryOf`), undefined where no row of the table names the endpoint;
 * and the caller as it acts in the factory of that request (`callerActingIn`), which its judgement and its handler are both given, so a
 * program factories share is held in each to what that factory lets its own program do. `refused` where the run's factory did not read.
 */
const callAsked = Effect.fnUntraced(function* (group: string, name: string, args: ReadonlyArray<unknown>) {
  const { caller, inRequest } = yield* ServedNow;
  const { params, query } = partsOf(args[0]);
  const endpoint = `${group}.${name}`;
  const of = yield* Effect.exit(Effect.tryPromise(() => inRequest(runFactoryOf(runNamedAlone(endpoint, params), caller))));
  if (Exit.isFailure(of) && !Cause.hasInterrupts(of.cause)) {
    yield* Effect.logWarning(`the call to ${endpoint} was not judged in its run's factory: ${Cause.pretty(of.cause)}`);
    return { refused: unjudged("the run's factory could not be read") } as const;
  }
  const judged = Exit.isFailure(of) ? undefined : grantRequestOf(endpoint, params, query, of.value);
  return { endpoint, judged, caller: callerActingIn(caller, judged?.request.factory ?? null) } as const;
});

/**
 * The judgement of the roles bound to the caller, for the call `asked` (`callAsked`): its request judged by the package
 * (`callJudged`), which `auth.canI` asks too. A user's ungranted call is refused at every mode, recorded nowhere, and a session's is
 * recorded once and refused where its verdict says so (`ungrantedAnswered`), but one no session makes, which no rule could grant:
 * refused `PersonOnly` and recorded nowhere as ungranted. A call refused answers `Forbidden`, reason `ungranted`,
 * naming the factory that refuses and how to add the rule. Where a mode cannot be read, or the roles cannot be read while a factory is at
 * refuse, the call is answered `Failed`, never let through unjudged; at record whatever else fails here is logged and the handler runs as
 * it would have.
 * @param asked What the call asks, and the caller as it acts there.
 * @param route The method and path of the request, which a refusal names.
 * @param held Whether the person keeps the call (`callKept`): refused unless a role grants it, at every mode, even where no row of the
 *   table of request attributes names its endpoint.
 * @returns The refusal to answer, or undefined where the handler runs.
 */
const grantJudged = Effect.fnUntraced(function* (
  { endpoint, judged, caller }: Exclude<Effect.Success<ReturnType<typeof callAsked>>, { readonly refused: unknown }>,
  route: string,
  held: boolean,
) {
  const s = yield* ServedNow;
  const who = grantCallerOf(caller);
  if (judged === undefined) {
    if (caller.kind === 'user' && caller.name === OWNER_USER) return undefined;
    return held ? ungranted(heldUnnamedWords(route, who)) : undefined;
  }
  const serves = caller.kind === 'user' ? undefined : caller.shared?.serves;
  const call = yield* Effect.promise(() => s.inRequest(callJudged(judged.request, who, held, false, serves)));
  if (call.kind === 'unread') return yield* unreadAnswered(call, endpoint, judged.command);
  if (call.verdict.kind === 'granted') return undefined;
  if (call.verdict.kind === 'refused' && call.verdict.by === 'session' && who.kind === 'subject')
    return new Forbidden({
      details: { causes: [{ reason: 'PersonOnly' }] },
      message: sessionBarredWords(route, judged.request, judged.command, who),
    });
  if (who.kind === 'subject') return yield* ungrantedAnswered(s, judged, who, call.verdict, route, call.refusing);
  return call.verdict.kind === 'refused' ? ungranted(userUngrantedWords(route, judged.request, judged.command, who.name)) : undefined;
});

/**
 * `handler`, the handler of the endpoint `name` of the group `group`, judged for its caller, a user or an agent, by the roles bound to
 * it alone (`grantJudged`), which record, and refuse where a factory's access mode says so, where the person keeps the call (`callKept`)
 * or where a session writes into a factory other than its own: a request past them answered 403, `Forbidden`, and the handler never run.
 * The owner is judged by its built-in binding.
 * @param group The endpoint's group.
 * @param name The endpoint's name in its group.
 * @param handler The endpoint's handler.
 */
const roleHandled = <Args extends ReadonlyArray<unknown>, A, E, R>(
  group: string,
  name: string,
  handler: (...args: Args) => Effect.Effect<A, E, R>,
) =>
  ((...args) =>
    Effect.gen(function* () {
      const request = yield* HttpServerRequest.HttpServerRequest;
      const method = methodOf(group, name) ?? 'POST';
      const route = `${method} ${new URL(request.url, 'http://api').pathname}`;
      const parts = partsOf(args[0]);
      const held = callKept(`${group}.${name}`, { method, query: parts.query, payload: parts.payload });
      const asked = yield* callAsked(group, name, args);
      const refused = 'refused' in asked ? asked.refused : yield* grantJudged(asked, route, held);
      if (refused !== undefined) return HttpServerResponse.jsonUnsafe(bodyOf(refused), { status: statusOf(refused) });
      if ('refused' in asked) return yield* Effect.die('a call refused reached its handler');
      return yield* Effect.updateService(handler(...args), ServedNow, (served) => ({ ...served, caller: asked.caller }));
    })) satisfies (
    ...args: Args
  ) => Effect.Effect<A | HttpServerResponse.HttpServerResponse, E | ApiError, R | ServedNow | HttpServerRequest.HttpServerRequest>;

/**
 * `handlers`, the handlers of the group `group`, with each endpoint's handler judged first by its roles (`roleHandled`), and each GET
 * endpoint's given through `readHandled` as it is registered: every other key as it is.
 */
const boundedHandlers = <H>(group: string, handlers: H) => {
  const target = handlers as H & Handling;
  const bounded: H = new Proxy(target, {
    get: (held, key, receiver) =>
      key !== 'handle'
        ? Reflect.get(held, key, receiver)
        : (name: string, handler: (...args: never[]) => Effect.Effect<unknown, unknown, unknown>, options?: unknown) => {
            const read = isRead(group, name) ? readHandled(`${group}.${name}` as ApiGetName, handler) : handler;
            held.handle(name, roleHandled(group, name, read), options);
            return bounded;
          },
  });
  return bounded;
};

/**
 * `HttpApiBuilder.group`, every endpoint's handler of the group judged first by its roles (`roleHandled`)
 * and every GET endpoint's given through `readHandled`, so no read the group serves answers past the app's bound: what every group of the
 * `Api` is built with (serve.ts' groups; `test/bounded.test.ts` names any read that answers past it).
 * @param api The Api the group is of.
 * @param group The group's name.
 * @param build What gives the group's handlers.
 */
export const readsBounded: typeof HttpApiBuilder.group = (api, group, build) =>
  HttpApiBuilder.group(api, group, (handlers) => build(boundedHandlers(group, handlers)));
