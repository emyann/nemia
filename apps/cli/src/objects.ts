/**
 * The client of the objects: `objects`' `Api` made into its one typed client (`apiClient`) over the url of the daemon serving this
 * store, found by its lease (`where.ts`) and, where none listens there, started once and waited for until it is ready (`daemon.ts`). A
 * read asks it once through `asked`, which answers the decoded object, or throws a `Refused` the bin prints and exits with.
 *
 * A refusal of the `Api`'s, any object of its Status shape (`kind: 'Status'`: `NotFound`, `Invalid`, `InternalError`, …), is the api's
 * own words and reason, exit 2, but a `Conflict` of the reason `Conflict`, a stale version, exit 1. Every request carries the token
 * this client calls with (`callerToken`). A 404 whose body is no refusal is a daemon older than this client, refused naming the
 * restart; another status the `Api` declares no error for is said in the api's words where it gave some (`Answered`); an answer that
 * does not decode as the `Api` says is one too, the daemon and this client being of two builds, exit 2, naming both releases as known
 * and `nemia version` (`undecoded`): a release check that let the call through as `unsaid` leaves the decode to guard what is read
 * back. A call the api takes and does not answer within `READ_BOUND_MS` gives up, refused naming the service's status and its restart:
 * it starts no daemon, since one holds the port and took the request.
 */
import { Cause, Effect, Exit, Option, Result } from 'effect';
import { FetchHttpClient, HttpClientError } from 'effect/http';
import { HttpApiClient } from 'effect/http-api';
import {
  Answered,
  Api,
  apiClient,
  type ApiClient,
  type APIResource,
  Conflict,
  LIST_PAGE,
  pageJudged,
  pageRefusedAs,
  READ_BOUND_MS,
  RETURN_MINIMAL,
  type Status,
  type Table,
  timedOut,
} from 'objects';

/**
 * The headers of a write whose verb prints nothing of its object's text (`inbox add`, `propose`, `apply`, `edit`): `Prefer:
 * return=minimal`, so the api answers the object as a list serves it, without its files' content.
 */
export const MINIMAL = { prefer: RETURN_MINIMAL };
import { callerToken, olderThanThis, unanswered } from './client.ts';
import { Refused, statusWords } from './refused.ts';
import { servedWith } from './daemon.ts';
import { clientRelease } from './release.ts';
import { resourceNamed } from './objects/resource.ts';

/** The URL of each endpoint of the `Api`, built by its typed route table (`urlsAt`). */
export type ObjectsUrls = ReturnType<typeof urlsAt>;

/**
 * The URLs of the `Api`'s endpoints at `base`, built by the same typed layout the client calls, so a route is never spelled by hand.
 * @param base The daemon's url the routes are read against.
 */
export const urlsAt = (base: string) => HttpApiClient.urlBuilder(Api, { baseUrl: base });

/** What a read asks of: every group of the `Api`, each endpoint a method. */
export type ObjectsClient = ApiClient;

/**
 * A refusal of the `Api`'s, in the api's own error shape: a `Status` whose `message` is the api's sentence naming the fix, at whatever
 * status it declares it (`objects`' `api-errors.ts`: a caller refused, `Forbidden`, a token it does not take, `Unauthorized`, a 500 in
 * its own words, `InternalError`, among them), said and exited with as every other. Read by its shape rather than a list of its
 * classes, so a refusal the api declares later is said in its words too, never taken for an answer of another release.
 */
const isRefusal = (err: unknown): err is Status =>
  typeof err === 'object' &&
  err !== null &&
  (err as { readonly kind?: unknown }).kind === 'Status' &&
  typeof (err as { readonly message?: unknown }).message === 'string';

/** The first failure of `exit`, if it failed with one. */
const failureOf = <A, E>(exit: Exit.Exit<A, E>) =>
  Exit.isFailure(exit) ? Option.getOrUndefined(Cause.findErrorOption(exit.cause)) : undefined;

/**
 * `call` asked of the client at `base`, each request of it carrying `headers`, and the token this client calls with (`callerToken`) where
 * `carried` is left on (a pairing turns it off, since that token is another server's, `askedBare`), and run to its end or until
 * `boundMs` is gone, when it is interrupted and fails with a timeout (`timedOut`).
 */
const attempt = <A, E>(
  base: string,
  call: (client: ObjectsClient) => Effect.Effect<A, E>,
  boundMs: number,
  env: NodeJS.ProcessEnv,
  headers: Readonly<Record<string, string>>,
  carried = true,
) =>
  Effect.runPromiseExit(
    Effect.flatMap(apiClient({ baseUrl: base, token: carried ? callerToken(env) : undefined, headers, boundMs }), call).pipe(
      Effect.provide(FetchHttpClient.layer),
    ),
  );

/** A daemon that took the read and did not answer it within `boundMs`: refused, naming its status and its restart. */
const notInTime = (verb: string, base: string, boundMs: number) =>
  new Refused(
    `the daemon at ${base} did not answer \`nemia ${verb}\` within ${boundMs / 1000} s. See whether it is up, \`nemia service status\`, or restart it, \`nemia service restart\``,
    2,
    undefined,
    'Timeout',
  );

/**
 * The releases a read was asked between, as far as they are known: the daemon's (`Health.release`; null where its health says none,
 * undefined where it was not read, as for a server a pairing asks) and this client's (`clientRelease`; null for a checkout).
 */
export type Releases = { readonly daemon: string | null | undefined; readonly client: string | null };

/** How `releases` say each side: the daemon's release or that it says none, this client's tag or that it is a checkout. */
const sidesOf = ({ daemon, client }: Releases) =>
  `the daemon ${daemon === undefined ? 'was not asked its release' : daemon === null ? 'says no release (GET /api/health)' : `runs ${daemon}`}, and this nemia is ${client ?? 'a checkout'}`;

/**
 * An answer of the daemon at `base` to `nemia <verb>` that does not decode by the `Api`'s Schema (`failed`, what the decode said): a
 * daemon of another build than this client's, which may say no release at all, so `releaseMet`'s `unsaid` let it through. Refused, exit
 * 2, naming both releases as `releases` know them and `nemia version` on both machines.
 * @param verb The verb the person typed, named in the refusal.
 * @param base The daemon's url that answered.
 * @param failed What the decode failed with, its message named.
 * @param releases The daemon's release and this client's, as far as they are known.
 */
const undecoded = (verb: string, base: string, failed: unknown, releases: Releases) =>
  new Refused(
    `nemia ${verb}: the daemon at ${base} answered in a shape this nemia does not read (${failed instanceof Error ? failed.message : String(failed)}): ${sidesOf(releases)}. ` +
      "Type `nemia version` on both machines, then upgrade the older to the other's release: this machine with `nemia upgrade <tag>`, the server with `nemia server upgrade <tag>`; or run this command with the nemia of the daemon's release",
  );

/**
 * The answer of `exit`, or the refusal it is as a person reads it, for the read `verb` names, of the daemon at `base`, which had `boundMs`
 * to answer, the two sides being of `releases`.
 */
function answerOf<A, E>(exit: Exit.Exit<A, E>, verb: string, base: string, boundMs: number, releases: Releases) {
  if (Exit.isSuccess(exit)) return exit.value;
  const failed = failureOf(exit);
  if (failed === undefined) throw Cause.squash(exit.cause);
  if (timedOut(failed)) throw notInTime(verb, base, boundMs);
  if (isRefusal(failed)) return thrown(failed, failed instanceof Conflict && failed.reason === 'Conflict' ? 1 : 2);
  if (failed instanceof Answered) {
    if (failed.status === 404) throw olderThanThis(verb, base, failed.path);
    throw new Refused(
      failed.said ??
        `the daemon at ${base} answered ${failed.status} to ${failed.path}, which this nemia does not read: restart it, \`nemia service restart\``,
    );
  }
  if (HttpClientError.isHttpClientError(failed) && failed.reason._tag === 'TransportError') throw unanswered(verb, base, failed);
  throw undecoded(verb, base, failed, releases);
}

/**
 * A refusal in the api's own words, exited with `code`: 1 for a `Conflict` that is a stale version, as the old path exits; 2 for any
 * other, a name taken (`AlreadyExists`) among them.
 */
const thrown = (status: Status, code: number): never => {
  throw new Refused(statusWords(status), code, status);
};

/**
 * What `call` answers of the objects' client, for the read `verb` names, in a process whose environment is `env`: asked once, of the
 * daemon `served` made ready, within `boundMs`, each request carrying `headers`.
 * @param verb The verb the person typed, named in a refusal.
 * @param call What is asked of the typed client.
 * @param env The environment read for the context in use, the store and the token.
 * @param boundMs How long the call has to answer, in ms: `READ_BOUND_MS` where it is left out.
 * @param headers Headers each request carries besides the token, none where they are left out.
 */
export async function asked<A, E>(
  verb: string,
  call: (client: ObjectsClient) => Effect.Effect<A, E>,
  env: NodeJS.ProcessEnv = process.env,
  boundMs: number = READ_BOUND_MS,
  headers: Readonly<Record<string, string>> = {},
) {
  const { base, release } = await servedWith(verb, env);
  return answerOf(await attempt(base, call, boundMs, env, headers), verb, base, boundMs, {
    daemon: release,
    client: clientRelease(),
  }) satisfies A;
}

/**
 * What `call` answers of the objects' client, as `asked` answers it, but of a daemon of any release: the client/daemon release check
 * left out (`servedWith` given no client release), for `nemia server upgrade` alone, the verb that repairs a mismatch and talks to a
 * newer daemon on purpose once it has restarted. The decode by the `Api`'s Schemas still refuses a shape this client does not read.
 * @param verb The verb the person typed, named in a refusal.
 * @param call What is asked of the typed client.
 * @param env The environment read for the context in use, the store and the token.
 * @param boundMs How long the call has to answer, in ms: `READ_BOUND_MS` where it is left out.
 */
export async function askedAcross<A, E>(
  verb: string,
  call: (client: ObjectsClient) => Effect.Effect<A, E>,
  env: NodeJS.ProcessEnv = process.env,
  boundMs: number = READ_BOUND_MS,
) {
  const { base, release } = await servedWith(verb, env, null);
  return answerOf(await attempt(base, call, boundMs, env, {}), verb, base, boundMs, { daemon: release, client: clientRelease() });
}

/**
 * What `call` answers of the objects' client at `base`, a server no context names yet (`nemia pair <url>`), for the verb `verb` names:
 * asked once, within `boundMs`, carrying no token at all, since the token of the context in use is another server's and is never sent
 * to this one. Refused as `asked` refuses.
 * @param verb The verb the person typed, named in a refusal.
 * @param base The server's url to ask.
 * @param call What is asked of the typed client.
 * @param boundMs How long the call has to answer, in ms: `READ_BOUND_MS` where it is left out.
 */
export async function askedBare<A, E>(
  verb: string,
  base: string,
  call: (client: ObjectsClient) => Effect.Effect<A, E>,
  boundMs: number = READ_BOUND_MS,
) {
  return answerOf(await attempt(base, call, boundMs, {}, {}, false), verb, base, boundMs, {
    daemon: undefined,
    client: clientRelease(),
  }) satisfies A;
}

/**
 * A list's page, of a list that answers a `Table` only where asked for one (`TABLE_ACCEPT`), which a read of its objects never asks: a
 * `Table` all the same is an api this client does not read, said as such.
 * @param listed The list asked for, which answers its page or a `Table`.
 */
export const pageOf = <L extends { readonly items: readonly unknown[] }, E>(listed: Effect.Effect<L | Table, E>) =>
  Effect.flatMap(listed, (list) =>
    'items' in list
      ? Effect.succeed(list)
      : Effect.fail(new Error('the api answered a Table to a list asked for its objects: restart it, `nemia service restart`')),
  ) satisfies Effect.Effect<L, E | Error>;

/** The page of a list asked: `limit`, and past the first page the `continue` the page before answered, sent back as it is. */
export type PageAsked = { readonly limit: string; readonly continue?: string };

/**
 * A page of a list as the api answers one: its objects (`items`), and for the runs each it could not judge (`unjudged`), or its `Table`'s
 * rows, and where the page stands.
 */
type Paged = { readonly metadata: { readonly continue?: string } } & (
  | { readonly items: readonly unknown[]; readonly unjudged?: readonly unknown[] }
  | { readonly rows: readonly unknown[] }
);

/**
 * The pages of one list read as one: the first page's shape, every page's objects (and runs not judged, absent where no page has any) or
 * rows in order, the last page's metadata.
 */
const joined = <P extends Paged>(first: P, pages: readonly P[]) => {
  const { metadata } = pages.at(-1) ?? first;
  if ('rows' in first) return Object.assign({}, first, { metadata, rows: pages.flatMap((page) => ('rows' in page ? page.rows : [])) });
  const unjudged = pages.flatMap((page) => ('items' in page ? (page.unjudged ?? []) : []));
  return Object.assign(
    {},
    first,
    { metadata, items: pages.flatMap((page) => ('items' in page ? page.items : [])) },
    unjudged.length === 0 ? {} : { unjudged },
  );
};

/**
 * One page of a list, from the `continue` `after` (none for the first), of `most` objects or, where the api refuses that for its length,
 * of the first half of it that fits (`pageJudged`), with the size that fitted; any other refusal is the page's, asked once.
 */
const pageFitting = <P extends Paged, E>(ask: (page: PageAsked) => Effect.Effect<P, E>, most: number, after: string | undefined) =>
  Effect.gen(function* () {
    let limit = most;
    for (;;) {
      const answered = yield* Effect.result(ask({ limit: String(limit), ...(after === undefined ? {} : { continue: after }) }));
      if (Result.isSuccess(answered)) return { page: answered.success, limit };
      const refusal = answered.failure;
      const judged = pageJudged(isRefusal(refusal) ? pageRefusedAs(refusal) : 'refused', limit);
      if (judged.kind !== 'smaller') return yield* Effect.fail(refusal);
      limit = judged.limit;
    }
  });

/**
 * Every page of a list, read as one, for a client that prints the list whole: `ask` asked for a page of `LIST_PAGE.most` and again with
 * the `continue` each page answers, until a page answers none (the api answers a page of `LIST_PAGE.byDefault` to a list asked with no
 * `limit`, and `continue` on every page but the last). A page refused for its length is asked again from the same place at half the size,
 * which the pages after it keep (`pageFitting`), so the list is read whole on a store whose longest page is past the api's bound. A page
 * that answers back the `continue` it was asked with is an api that would be asked forever, refused naming the restart.
 * @param ask Asks for one page of the list, given its `limit` and the `continue` the page before answered.
 */
export const everyPage = <P extends Paged, E>(ask: (page: PageAsked) => Effect.Effect<P, E>) =>
  Effect.gen(function* () {
    let { page: first, limit } = yield* pageFitting(ask, LIST_PAGE.most, undefined);
    const pages = [first];
    let sent: string | undefined;
    let next = first.metadata.continue;
    while (next !== undefined && next !== '') {
      if (next === sent)
        return yield* Effect.fail(
          new Error('the api answered a page the same `continue` it was asked with: restart it, `nemia service restart`'),
        );
      sent = next;
      const fitted = yield* pageFitting(ask, limit, next);
      limit = fitted.limit;
      pages.push(fitted.page);
      next = fitted.page.metadata.continue;
    }
    return joined(first, pages);
  }) satisfies Effect.Effect<P, E | Error> as Effect.Effect<P, E | Error>;

/**
 * Every resource the api serves (`GET /api`), for the verb `verb` names: what `get`, `apply` and `explain` resolve a word against.
 * @param verb The verb the person typed, named in a refusal.
 * @param env The environment read for the context in use, the store and the token.
 */
export const discovered = async (verb: string, env: NodeJS.ProcessEnv = process.env) =>
  (await asked(verb, (client) => client.discovery.resources({ query: {} }), env)).resources;

/** The kinds' own resources of `resources`, by their plurals: what a refusal names. */
const servedNames = (resources: readonly APIResource[]) =>
  resources
    .filter((r) => !r.name.includes('/'))
    .map((r) => r.name)
    .join(', ');

/**
 * The resource `word` names among `resources`, in any case, for the verb `verb` names (`resourceNamed`); refused, naming the resources
 * there are and the command that explains one, where it names none.
 * @param verb The verb the person typed, named in the refusal.
 * @param resources The resources discovery lists.
 * @param word The word typed, in any case.
 */
export function resourceFor(verb: string, resources: readonly APIResource[], word: string) {
  const named = resourceNamed(resources, word.toLowerCase());
  if (!('refused' in named)) return named;
  throw new Refused(
    `nemia ${verb}: the api serves no resource named "${word}". It serves ${servedNames(resources)}: see one with \`nemia explain <resource>\``,
  );
}
