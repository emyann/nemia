/**
 * The mount: every request under `/api/` no Hono route before it answered, handed to the one web handler built from `objects`' `Api`
 * (`HttpApiBuilder.layer(Api)` with its groups' handlers, `HttpRouter.toWebHandler`, sharing the app runtime's memo map). app.ts mounts it
 * with one line, `.all(MOUNT, mount(runtime))` (endpoints.ts), after the routes still on Hono: a path the `Api` gains is served once its
 * handler is given in `objectsHandler`, with nothing else to change.
 *
 * Each request runs in `served`, after the app's runtime, `saidRequest`, `callerGate` and the write guard (`writeGuard`, guard.ts), and is
 * handed on with the request's services (`ServedNow`): so a handler reads the app's one informer, its `StoreRoot`, its place and its memo,
 * the request says one line, and its reads are counted (`POLL_READS`). A handler of a namespaced kind is placed in its namespace's factory
 * by `answeredIn` (refused.ts), never by a route.
 *
 * Every list the `Api` serves is watched (`watchable`, src/watch/watch.ts): a GET whose endpoint's success is a `<Kind>List`, read off the
 * `Api` (`listAt`, `endpointOf` in endpoints.ts), never off a hand list, and so is whether it answers a `Table`. The Event lists'
 * watch follows the feed instead of reading it again (`eventsFollowed`); the Run lists are a watched kind, served from the runs' status
 * records, like any other.
 *
 * What HttpApi answers on its own is said in the api's words, as every other refusal of the api: a request its decoding refuses — a path's
 * name, a query or a body its endpoint's Schema does not take — is a 400 `BadRequest` naming the refused key (`field`,
 * `payload.spec.nodes`) and pointing at the document (`decodeRefused`); an answer past the app's bound a 422 saying how to narrow it
 * (`answerRefused`); a body over `OBJECT_BODY_LIMIT` a 413 naming the limit, one of a content-type its endpoint does not take a 415;
 * and a path
 * no endpoint serves the api's own 404 (`noRoute`), whatever router missed it.
 *
 * A 500 says what it was answered for: the handler's own logger is off (`disableLogger`), `saidRequest` saying each request, so Effect's
 * reporter keeps what each request failed or died of (`causesKept`), and the mount logs it beside the request's line, its stack whole
 * (`causesSaid`), where the answer is a 500 and only there.
 */
import { ByteSize, Context, Effect, ErrorReporter, Layer, Option } from 'effect';
import { HttpIncomingMessage, HttpRouter, HttpServer, HttpServerRequest, HttpServerResponse } from 'effect/http';
import { HttpApiBuilder, HttpApiError } from 'effect/http-api';
import type { Context as RequestContext } from 'hono';
import { Api, BadRequest, Invalid, NotFound, PATH_NAME_MOST, refusedIn, RequestEntityTooLarge, UnsupportedMediaType } from 'objects';
import { type ApiEnv, type ApiRuntime, served } from '../layer.ts';
import { cardsHandlers } from './cards.ts';
import {
  libraryAddsHandlers,
  secretsHandlers,
  skillUsesHandlers,
  factoriesHandlers,
  hiresHandlers,
  mcpServersHandlers,
  schedulesHandlers,
  triggersHandlers,
  volumesHandlers,
  programsHandlers,
} from '../factory/index.ts';
import { agentsHandlers } from '../agents/index.ts';
import { skillsHandlers } from '../skills/index.ts';
import { workflowsHandlers } from '../workflows/index.ts';
import { productsHandlers } from '../products/products.ts';
import { proposalsHandlers } from '../proposals/proposals.ts';
import { catalogsHandlers } from '../catalogs/handlers.ts';
import {
  clusterRoleBindingsHandlers,
  clusterRolesHandlers,
  roleBindingsHandlers,
  rolesHandlers,
  ungrantedCallsHandlers,
} from '../roles/index.ts';
import { AnswerPastBound } from './answer-bound.ts';
import { endpointOf } from './endpoints.ts';
import { minimalAnswered } from './minimal.ts';
import { revisioned } from './revisioned.ts';
import { answeredWith, bodyOf, ServedNow } from './refused.ts';
import { runsHandlers } from './runs.ts';
import { filesHandlers } from '../files/files.ts';
import { stepsHandlers } from '../steps/index.ts';
import { type Listed, ListedNames, type NamedList, watchable } from '../watch/index.ts';
import { discoveryHandlers } from '../discovery/discovery.ts';
import { eventsFollowed, eventsHandlers, subscriptionsHandlers } from '../feed-objects/index.ts';
import { addOnsHandlers, factoryTemplateHandlers, templatesHandlers } from '../template-objects/index.ts';
import { placesHandlers } from '../places/handlers.ts';
import { serverHandlers, sessionHandlers } from '../server/index.ts';
import { nemiaHandlers } from '../nemia/index.ts';
import { readinessHandlers } from '../readiness/readiness.ts';
import { foldersHandlers } from '../folders/folders.ts';
import { upgradesHandlers } from '../upgrades/index.ts';
import { linksHandlers, pairingsHandlers } from '../pairing/pairing.ts';
import { tokensHandlers, usersHandlers } from '../tokens/index.ts';
import { auditHandlers } from '../audit/index.ts';
import { authHandlers } from '../auth/auth.ts';
import { viewsHandlers } from '../views/views.ts';

/** Where every path the api serves is listed, with what each takes. */
const DOCUMENT = 'GET /openapi/v3/nemia/v1';

/**
 * The most a write's body may be: 1 MiB. The largest object a client writes today is a skill whose body is a whole SKILL.md, 46 KB for
 * the largest in this repository (the orchestrator's `nemia/skills/verbs`), and a workflow written whole with its steps' prompts is
 * tens of KB: 1 MiB is twenty times the largest, and far below what holding a body in memory costs the api.
 */
export const OBJECT_BODY_LIMIT = ByteSize.mebibytes(1);

/** A card's create, whole write or edit: a body past the limit there is a card's text, which a file carries instead. */
const CARD_PATH = /^\/api\/namespaces\/[^/]+\/cards(?:\/[^/]+(?:\/source)?)?$/;

/**
 * A start of a workflow or of a card: a body past the limit there is a file's bytes in its inputs, which an uploaded file carries instead.
 */
const START_PATH = /^\/api\/namespaces\/[^/]+\/(?:runs|cards\/[^/]+\/start)$/;

/** What a body past the limit is sent as instead, by the path it was sent to. */
const smallerOf = (path: string) => {
  if (CARD_PATH.test(path))
    return "Keep the card's text short, and attach what is long as a file: upload it (POST /api/namespaces/<namespace>/files, or by a link the tool upload_link answers), then name it under files, as nemia inbox add <idea> --file <path> does.";
  if (START_PATH.test(path))
    return 'Upload each file first (POST /api/namespaces/<namespace>/files, or by a link the tool upload_link answers), then name it under inputs by its id, as file, as nemia start --input <file> does.';
  return 'Send a smaller one.';
};

/** The limit as a refusal says it: its unit and its bytes. */
const OBJECT_BODY_LIMIT_SAID = `${ByteSize.format(OBJECT_BODY_LIMIT)} (${Number(OBJECT_BODY_LIMIT)} bytes)`;

/**
 * A path no route serves, a retired one among them (`/api/factories/:factory/servers`, `…/hires/:step`, `…/schedules/:workflow`), in the
 * api's words: a 404 naming the restart that makes a client and the api one build, and where the paths it serves are listed.
 * @param c The request's context.
 */
export function noRoute(c: RequestContext<ApiEnv>) {
  return answeredWith(
    c,
    new NotFound({
      details: { causes: [{ reason: 'FieldValueNotFound', field: 'path' }] },
      message: `${c.req.method} ${new URL(c.req.url).pathname} is no route of this api, which a client of another build may still ask: restart the daemon with \`nemia service restart\` so the two are one build, or ask a path ${DOCUMENT} lists.`,
    }),
  );
}

/**
 * The key a refused decode names, from the request's part it is in (`payload.spec.nodes`, `query.limit`, `params.name`), and what its
 * Schema says of it: the message it was declared with, where it says what to send instead, or what it expected there, read off the
 * issue by its `_tag` (objects' `refusedIn`).
 */
const refusedOf = (error: HttpApiError.HttpApiSchemaError) => {
  const [first] = refusedIn(error.cause.issue);
  const path = (first?.path ?? []).map(String);
  return { field: [error.kind.toLowerCase(), ...path].join('.'), said: first && (first.message ?? first.expected) };
};

/**
 * A request HttpApi's decoding refused — its path's names, its query, its body (`HttpApiSchemaError`, which HttpApi answers with an empty
 * 400) — answered `BadRequest`, its refused key in `field` and the document named; an encoding of an answer that failed is left as it is,
 * a 500 its reporters say.
 */
const decodeRefused = HttpRouter.middleware(
  (httpEffect) =>
    Effect.catchDefect(httpEffect, (defect) => {
      if (!HttpApiError.HttpApiSchemaError.is(defect) || defect.kind === 'Body' || defect.kind === 'ResponseHeaders')
        return Effect.die(defect);
      return Effect.gen(function* () {
        const request = yield* HttpServerRequest.HttpServerRequest;
        const { field, said } = refusedOf(defect);
        return HttpServerResponse.jsonUnsafe(
          bodyOf(
            new BadRequest({
              message: `${request.method} ${new URL(request.url, 'http://api').pathname} does not read as its route takes it: \`${field}\` is not what it takes${said ? ` (${said})` : ''}. Send it in that shape: ${DOCUMENT} says each key and value.`,
              details: { causes: [{ reason: 'FieldValueInvalid', field }] },
            }),
          ),
          { status: 400 },
        );
      });
    }),
  { global: true },
);

/**
 * An answer its handler measured past the app's bound (`AnswerPastBound`, `readHandled` in answer-bound.ts), never encoded: answered 422
 * with the words that say how to narrow the read (its keys in `READS`) and the cause `AnswerTooLong`, at `query.limit` where the read is a
 * page. Whoever reads a list whole knows that cause by `objects`' `pageRefusedAs` and asks the page again shorter: a watch (`pagesOf`,
 * watch/pages.ts) and the client (`everyPage`, apps/cli).
 */
const answerRefused = HttpRouter.middleware(
  (httpEffect) =>
    Effect.catchDefect(httpEffect, (defect) =>
      defect instanceof AnswerPastBound
        ? Effect.succeed(
            HttpServerResponse.jsonUnsafe(
              bodyOf(
                new Invalid({
                  message: defect.message,
                  details: { causes: [{ reason: 'AnswerTooLong', ...(defect.paged ? { field: 'query.limit' } : {}) }] },
                }),
              ),
              { status: 422 },
            ),
          )
        : Effect.die(defect),
    ),
  { global: true },
);

/**
 * What a request's handling failed or died of, each once and in the order reported, as Effect's reporters are handed it (each an `Error`
 * with its stack, `ErrorReporter.make`'s pretty one): what the request's 500 is logged with (`causesSaid`). One per request, given
 * beside `ServedNow`.
 */
class RequestCauses extends Context.Service<RequestCauses, Error[]>()('api/objects/RequestCauses') {}

/**
 * The reporter the `Api`'s handler is built with (`ErrorReporter.make`, which skips interruptions and what is marked ignored, and hands
 * each error once): each failure and defect a request's fiber reports, kept in the request's `RequestCauses`. Effect reports every
 * failure, a refusal the `Api` answers in its own words among them, and the defect of an answer its schema did not encode, which HttpApi
 * answers with an empty 500: which of them is said is the request's status's to say.
 */
const causesKept = ErrorReporter.make(({ error, fiber }) => {
  const kept = Context.getOption(fiber.context, RequestCauses);
  if (Option.isSome(kept)) kept.value.push(error);
});

/**
 * The line a 500 the `Api` answered says beside its request's (`saidRequest`), at Error: what it failed or died of, its stack whole,
 * annotated as OpenTelemetry names an exception. Nothing where nothing was reported: a handler that answered the 500 itself, in the
 * failure's words, has said it (`answerError`, app.ts, on stderr).
 * @param request The request answered.
 * @param causes What its handling reported.
 */
const causesSaid = (request: Request, causes: readonly Error[]) => {
  if (causes.length === 0) return Effect.void;
  const pretty = causes.map((error) => error.stack ?? `${error.name}: ${error.message}`).join('\n');
  return Effect.logError(`${request.method} ${new URL(request.url).pathname} answered 500, of: ${pretty}`).pipe(
    Effect.annotateLogs({ 'exception.type': causes.map((error) => error.name).join(', '), 'exception.stacktrace': pretty }),
  );
};

/** Whether `response` already says a refusal of the api's: a JSON object whose `kind` is `Status`. */
const saysStatus = async (response: Response) => {
  try {
    const body: unknown = await response.clone().json();
    return typeof body === 'object' && body !== null && 'kind' in body && body.kind === 'Status';
  } catch {
    return false;
  }
};

/**
 * `response`, which the web handler answered `c`'s request with, in the api's words where HttpApi answered on its own with no Status:
 * a 404 the api's `noRoute`, a 413 the limit, a 415 a body of a content-type its endpoint does not take (JSON sent to the form a file is
 * uploaded as), a 400 its decoding said nothing of where the document is. Anything else as it is.
 */
async function inApiWords(c: RequestContext<ApiEnv>, response: Response) {
  if (response.status !== 400 && response.status !== 404 && response.status !== 413 && response.status !== 415) return response;
  if (await saysStatus(response)) return response;
  if (response.status === 404) return noRoute(c);
  const route = `${c.req.method} ${new URL(c.req.url).pathname}`;
  const message =
    response.status === 413
      ? `${route} was sent an object too large: a body may be ${OBJECT_BODY_LIMIT_SAID} at most. ${smallerOf(new URL(c.req.url).pathname)}`
      : response.status === 415
        ? `${route} does not take a body of the content-type sent (${c.req.header('content-type') ?? 'none'}): ${DOCUMENT} says what it takes.`
        : `${route} does not read as its route takes it. Send it in that shape: ${DOCUMENT} says each key and value.`;
  const refusal =
    response.status === 413
      ? new RequestEntityTooLarge({ message })
      : response.status === 415
        ? new UnsupportedMediaType({ message })
        : new BadRequest({ message });
  return answeredWith(c, refusal);
}

/**
 * The list a GET of `path` answers — its endpoint's success a `<Kind>List` — as the kind of its items, whether it answers a `Table` too and
 * whether it can be watched, or none where it is no list's.
 * @param path The request's path.
 */
const listAt = (path: string) => {
  const { kinds = [], watched = false } = endpointOf('GET', path) ?? {};
  const list = kinds.find((kind) => kind.endsWith('List'));
  return list === undefined ? undefined : { kind: list.replace(/List$/, ''), table: kinds.includes('Table'), watched };
};

/**
 * The web handler of the `Api`, its layer built in the app runtime's memo map: every group's handlers, so a group left out does not
 * compile. A name in a path may be as long as `PATH_NAME_MOST` says, where the router's own default is 100.
 * @param runtime The app's runtime, in whose memo map the layer is built.
 */
const objectsHandler = (runtime: ApiRuntime) =>
  HttpRouter.toWebHandler(
    HttpApiBuilder.layer(Api).pipe(
      Layer.provide([
        runsHandlers,
        filesHandlers,
        stepsHandlers,
        cardsHandlers,
        factoriesHandlers,
        mcpServersHandlers,
        libraryAddsHandlers,
        secretsHandlers,
        skillUsesHandlers,
        schedulesHandlers,
        triggersHandlers,
        hiresHandlers,
        volumesHandlers,
        programsHandlers,
        workflowsHandlers,
        agentsHandlers,
        skillsHandlers,
        proposalsHandlers,
        rolesHandlers,
        clusterRolesHandlers,
        catalogsHandlers,
        roleBindingsHandlers,
        clusterRoleBindingsHandlers,
        templatesHandlers,
        factoryTemplateHandlers,
        addOnsHandlers,
        placesHandlers,
        subscriptionsHandlers,
        eventsHandlers,
        discoveryHandlers,
        serverHandlers,
        nemiaHandlers,
        readinessHandlers,
        foldersHandlers,
        upgradesHandlers,
        pairingsHandlers,
        linksHandlers,
        tokensHandlers,
        usersHandlers,
        ungrantedCallsHandlers,
        productsHandlers,
        authHandlers,
        viewsHandlers,
        auditHandlers,
        sessionHandlers,
      ]),
      Layer.provide(decodeRefused),
      Layer.provide(answerRefused),
      Layer.provide(HttpServer.layerServices),
      Layer.provide(ErrorReporter.layer([causesKept])),
      Layer.provideMerge(Layer.succeed(HttpIncomingMessage.MaxBodySize, OBJECT_BODY_LIMIT)),
    ),
    { memoMap: runtime.memoMap, disableLogger: true, routerConfig: { maxParamLength: PATH_NAME_MOST } },
  );

/**
 * The mount over the app's runtime: each request in `served`, handed to the `Api`'s web handler with the request's services
 * (`ServedNow`), its answer in the api's words (`inApiWords`); a GET of a list through `watchable`, the
 * runs' a change of which is read by its names (`ListedNames`); a write asked
 * `Prefer: return=minimal` answered without its files' content (`minimalAnswered`).
 * @param runtime The app's runtime, whose handler serves the Api.
 */
export function mount(runtime: ApiRuntime) {
  const { handler } = objectsHandler(runtime);
  const answeredBy = (c: RequestContext<ApiEnv>, request: Request, names?: readonly string[]) =>
    served(c, async (s) => {
      const causes: Error[] = [];
      const response = await handler(
        request,
        Context.make(ServedNow, s).pipe(Context.add(RequestCauses, causes), Context.add(ListedNames, names)),
      );
      if (response.status === 500) await s.inRequest(causesSaid(request, causes));
      return inApiWords(c, response);
    });
  const handed: Listed = (c, request = c.req.raw) => answeredBy(c, request);
  const named: NamedList = answeredBy;
  const stamped = revisioned(handed, (method, path) => endpointOf(method, path)?.kinds ?? []);
  const answered = minimalAnswered(stamped);
  return (async (c) => {
    const list = c.req.method === 'GET' ? listAt(new URL(c.req.url).pathname) : undefined;
    if (list === undefined) return answered(c);
    return watchable(stamped, {
      ...list,
      ...(list.kind === 'Event' ? { follow: eventsFollowed } : {}),
      ...(list.kind === 'Run' ? { named } : {}),
    })(c);
  }) satisfies (c: RequestContext<ApiEnv>) => Promise<Response>;
}
