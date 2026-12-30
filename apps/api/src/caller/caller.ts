/**
 * Who a request is from: the token it presents (`Authorization: Bearer <token>`, else the board's cookie, `TOKEN_COOKIE`) and what its
 * route needs of one (`needOf`, proved by `apps/api/contracts/token-need.contract.ts`), asked of the
 * package (`sessionCaller`). Resolved once per request, before any router is reached (`callerGate`, app.ts), and put on the request for
 * `served` to hand every handler as `caller` (layer.ts): a proposal's handlers read it there.
 *
 * What a route needs: the MCP port (`/mcp`) always a standing token, one the person minted, held by the person or an agent; a route the api
 * answers (`API_PATHS`) a token, any live one, on every store, loopback included: no request to the api is the person for presenting none.
 * The three routes a client with no token yet reaches (a pairing asked or claimed, a first-visit link claimed) need none, as each judges
 * its own secret, and a page of the board (board/board.ts) none: it carries no data of the store. The person's own `nemia` presents the
 * credential the daemon keeps for it with nothing to type.
 *
 * Two routes take a credential that is no token, a one-use link's secret (`?link=`) sent with no bearer: a file's upload, an upload link's,
 * and a factory's export, an export link's. The link is claimed here (`uploadLinkClaimed`, `exportLinkClaimed`), before anything else of
 * the request is read, so the request is then whoever asked for the link: the guard, the roles, the record and the handler read that caller
 * as they read any. A link the store does not keep is refused 404, one of another namespace or factory 403, and one used or lapsed 409. On
 * every other route a link counts for nothing.
 *
 * Every request that presents a token is judged, whatever its route, not only the proposals': a session's client sends
 * its token on every request (apps/cli), so a token refused on a read is the same forged or ended token a write would carry, and a
 * session that learns so on its first request learns it before it acts. A header that is not `Bearer <token>`, no token where the route
 * needs one, a session's where it needs a standing one, and a token the store never minted or whose try is no longer the live one, are
 * refused 401 (`Unauthorized`, with its reason), answered by `answerError` (app.ts); on the MCP port with `WWW-Authenticate: Bearer`.
 */
import { Clock, Effect } from 'effect';
import type { MiddlewareHandler } from 'hono';
import { deleteCookie, setCookie } from 'hono/cookie';
import {
  exportLinkClaimed,
  FileReads,
  OWNER,
  PlaceService,
  sessionCaller,
  uploadLinkClaimed,
  type ProposalCaller,
  type TokenNeed,
} from 'agent-orchestrator';
import { TOKEN_COOKIE, type TokenRefusal } from 'objects';
import { TokenRefused as Unauthorized } from '../objects/refused.ts';
import type { NeedOf } from '../../contracts/token-need.contract.ts';
import {
  CLAIM_SEGMENT,
  EXPORT_SEGMENT,
  FACTORIES_PREFIX,
  FILES_SEGMENT,
  LINK_CLAIM_PATH,
  LINK_KEY,
  MCP_PATH,
  NAMESPACES_PREFIX,
  OPEN_METHOD,
  PAIRINGS_PATH,
} from './paths.ts';
import type { Presented } from '../../contracts/cookie-renewal.contract.ts';
import { bearerOf, cookieTokenOf } from '../guard.ts';
import { type ApiEnv, traceOf } from '../layer.ts';
import { Forgotten } from '../server/forgotten.ts';
import { cookieRenewed } from '../server/renewal.ts';
import { httpsBy, KEPT_SECONDS } from '../server/keeping.ts';
import { Engine, runPlaced, StoreConfig, StoreRoot } from '../store.ts';

/** The paths the api answers on, each with every path under it: the objects' routes and the OpenAPI document and its page. */
const API_PATHS = ['/api', '/openapi'] as const;

/**
 * Whether `path` is `root` or a path under it: joined with `+`, which the verifier reads, where it reads a template string as an unknown
 * string (`apps/api/contracts/token-need.contract.ts` joins it the same way).
 */
const under = (path: string, root: string) => path === root || path.startsWith(root + '/');

/**
 * Whether `path` is the MCP port's, or under it.
 * @param path The request's path.
 */
export const onPort = (path: string) => under(path, MCP_PATH);

/** Whether `path` is a pairing's claim, `/api/pairings/<id>/claim`, its id one segment that is not empty. */
const pairingClaim = (path: string) => {
  const id =
    path.startsWith(PAIRINGS_PATH + '/') && path.endsWith(CLAIM_SEGMENT) ? path.slice(PAIRINGS_PATH.length + 1, -CLAIM_SEGMENT.length) : '';
  return id !== '' && !id.includes('/');
};

/**
 * Whether `method` on `path` is one of the three routes a client with no token yet reaches, each judging the secret it is sent: `POST
 * /api/pairings`, `POST /api/pairings/:id/claim` and `POST /api/links/claim`.
 */
const openRoute = (method: string, path: string) =>
  method === OPEN_METHOD && (path === PAIRINGS_PATH || path === LINK_CLAIM_PATH || pairingClaim(path));

/** The namespace `path` uploads a file to, `/api/namespaces/<namespace>/files`, or the empty string where it is no such path. */
const uploadedTo = (path: string) => {
  const namespace =
    path.startsWith(NAMESPACES_PREFIX) && path.endsWith(FILES_SEGMENT) ? path.slice(NAMESPACES_PREFIX.length, -FILES_SEGMENT.length) : '';
  return namespace.includes('/') ? '' : namespace;
};

/** The factory `path` exports, `/api/factories/<name>/export`, or the empty string where it is no such path. */
const exportedFrom = (path: string) => {
  const name =
    path.startsWith(FACTORIES_PREFIX) && path.endsWith(EXPORT_SEGMENT) ? path.slice(FACTORIES_PREFIX.length, -EXPORT_SEGMENT.length) : '';
  return name.includes('/') ? '' : name;
};

/**
 * Whether `path` is one the api answers on (`API_PATHS`): any other but the port's is a page of the board (board/board.ts).
 * @param path The request's path.
 */
export const answered = (path: string) => API_PATHS.some((root) => under(path, root));

/**
 * What a request of `method` to `path` needs of a token: a standing one on the MCP port; none on the three routes a client with no token
 * yet reaches (`openRoute`), each judging its own secret; its one-use link (`link`) on a file's upload or a factory's export that presents
 * one; a token, any live one, on every other route the api answers, exposed or not; and none on a page of the board, which carries no data
 * of the store, so that a browser with no token loads the page that asks for one.
 * @param method The request's method, in upper case.
 * @param path The request's path.
 * @param link Whether the request presents a one-use link and no bearer.
 */
export const needOf: NeedOf = (method, path, link) => {
  if (onPort(path)) return 'standing';
  if (openRoute(method, path)) return 'none';
  if (link && method === 'POST' && uploadedTo(path) !== '') return 'link';
  if (link && method === 'GET' && exportedFrom(path) !== '') return 'link';
  return answered(path) ? 'token' : 'none';
};

/** How a client sends a token, and where the person finds or mints one. */
const SEND =
  "send one as `Authorization: Bearer <token>`: the owner's own `nemia` on the store's machine sends the one the daemon keeps for it, `nemia open` opens the board signed in, and `nemia token add <name> --user <user>` mints another";

/** Why a token is refused for `reason`, and what the person who sent it does next. */
const REFUSED_WORDS: Readonly<Record<TokenRefusal, string>> = {
  UnknownToken: `no token the store keeps is this one, a session's or yours (a token of yours removed with nemia token rm is refused, and a session's is removed once its try has ended: run the command from the session its run filed): ${SEND}`,
  SessionEnded:
    "the try this session's token was minted for is no longer its step's live one, and a session's token ends with its try: run the command from the session its run filed, which carries WF_SESSION_TOKEN",
  TokenRequired: `every route of the api and the MCP port takes a token, on loopback as on a shared address, so a request with none is refused: ${SEND}`,
  UserTokenRequired: `the MCP port takes a standing token that signs in a user (\`nemia token add <name> --user <user>\`), never a session's: ${SEND}`,
  TokenExpired: `the token has expired: create another on the board's Tokens page, or with \`nemia token add <name> --user <user> --expires 30d\`: ${SEND}`,
};

/**
 * The caller `token` is (`undefined`: none presented), asked of the package over the app's engine and store for a route that needs `need`;
 * refused, `Unauthorized`. A request with no token is the user `owner` (`OWNER`, what an in-process program is) only on a route that
 * needs none
 * (a pairing asked or claimed, or a first-visit link claimed, each judging its own secret, and a page of the board, which carries no data
 * of the store); on any other the package refuses it.
 * @param c The request's context, whose app's engine and store are asked.
 * @param token The token the request presents, or undefined where it presents none.
 * @param need What the request's route needs of a token (needOf).
 */
async function callerBy(c: Parameters<MiddlewareHandler<ApiEnv>>[0], token: string | undefined, need: TokenNeed) {
  if (token === undefined && need === 'none') return OWNER;
  const { e, placed } = await c.var.runtime.runPromise(
    Effect.gen(function* () {
      const placed = {
        placeService: yield* PlaceService,
        home: yield* StoreRoot,
        config: yield* StoreConfig,
        trace: yield* traceOf(c),
        reads: c.var.reads ?? (yield* FileReads),
      };
      return { e: yield* Engine, placed };
    }),
  );
  const caller = await runPlaced(placed, e, sessionCaller(token, need));
  if (caller.kind !== 'refused') return caller;
  throw new Unauthorized({
    reason: caller.reason,
    exposed: placed.config.exposed,
    message: `${c.req.method} ${c.req.path} refuses its request (${caller.reason}): ${REFUSED_WORDS[caller.reason]}.`,
  });
}

/**
 * The caller a request by the link `secret` is: whoever asked for it, once the link's claim is marked, at the time the clock reads; or the
 * link refused, as the package refuses it. A factory's export claims an export link, and a file's upload an upload link.
 */
async function askerOf(c: Parameters<MiddlewareHandler<ApiEnv>>[0], secret: string) {
  const { home, nowMs } = await c.var.runtime.runPromise(Effect.all({ home: StoreRoot, nowMs: Clock.currentTimeMillis }));
  const factory = exportedFrom(c.req.path);
  return (
    factory === '' ? uploadLinkClaimed(home, secret, uploadedTo(c.req.path), nowMs) : exportLinkClaimed(home, secret, factory, nowMs)
  ) satisfies ProposalCaller;
}

/**
 * The middleware that puts the request's caller on it (`c.var.caller`), or refuses it 401 before any router is reached: the need its
 * route has of a token (`needOf`) judged with the token it presents. A refusal on the MCP port says `WWW-Authenticate: Bearer`, as a
 * client of the port reads it; a refusal of a token presented by the board's cookie alone clears the cookie, so a browser holding one
 * gone stale (its token removed with `nemia token rm`) sends none after, and the board's token page asks for another. A read the
 * person's cookie alone signed in sets the cookie again for its whole keeping (`cookieRenewed`), so a board in use stays signed in,
 * unless Forget cleared its token while the read was answered (`Forgotten`).
 * @param c The request's context, given the caller.
 * @param next The rest of the request's handling, reached once the caller is put.
 */
export const callerGate: MiddlewareHandler<ApiEnv> = async (c, next) => {
  let judged: { readonly caller: ProposalCaller; readonly presented: Presented };
  try {
    judged = await callerOfRequest(c);
  } catch (err) {
    if (err instanceof Unauthorized && onPort(c.req.path)) c.header('WWW-Authenticate', 'Bearer');
    if (err instanceof Unauthorized && bearerOf(c.req.header('authorization')) === undefined && cookieTokenOf(c) !== undefined)
      deleteCookie(c, TOKEN_COOKIE, { path: '/', httpOnly: true, sameSite: 'Strict' });
    throw err;
  }
  c.set('caller', judged.caller);
  c.set('presented', judged.presented);
  await next();
  const token = cookieTokenOf(c);
  if (token === undefined) return;
  const forgotten = await c.var.runtime.runPromise(
    Effect.gen(function* () {
      return (yield* Forgotten).forgotten(token, yield* Clock.currentTimeMillis);
    }),
  );
  if (cookieRenewed(c.req.method, judged.presented, judged.caller.kind, forgotten))
    setCookie(c, TOKEN_COOKIE, token, {
      path: '/',
      httpOnly: true,
      sameSite: 'Strict',
      secure: httpsBy(c.req.header('x-forwarded-proto'), c.req.url),
      maxAge: KEPT_SECONDS,
    });
};

/**
 * The caller a request is, by the token it presents and what its route needs of one, and where that token came from (`presented`);
 * refused, `Unauthorized`. Read in this order: the bearer, a one-use link on the two routes that take one (`askerOf`), the cookie, so a
 * link beside a bearer is left unspent. The token is the bearer (`Authorization: Bearer <token>`), else the board's cookie (`TOKEN_COOKIE`,
 * which `POST /api/session` sets) on a path the api answers or the port's: a page of the board carries no data and reads no cookie, so one
 * gone stale still loads the page that asks for a token.
 */
async function callerOfRequest(c: Parameters<MiddlewareHandler<ApiEnv>>[0]) {
  const path = c.req.path;
  const bearer = bearerOf(c.req.header('authorization'));
  if (bearer === null)
    throw new Unauthorized({
      exposed: await c.var.runtime.runPromise(Effect.map(StoreConfig, (config) => config.exposed)),
      message: `${c.req.method} ${path} reads its Authorization header as \`Bearer <token>\`, and this one is not: send a token as \`Authorization: Bearer <token>\` — a session's is in $WF_SESSION_TOKEN, and \`nemia token add <name> --user <user>\` mints one of yours.`,
    });
  const link = bearer === undefined ? c.req.query(LINK_KEY) : undefined;
  const need = needOf(c.req.method, path, link !== undefined);
  if (need === 'link') return { caller: await askerOf(c, link ?? ''), presented: 'link' as const };
  const cookie = bearer === undefined && (onPort(path) || answered(path)) ? cookieTokenOf(c) : undefined;
  const token = bearer ?? cookie;
  const presented: Presented = bearer !== undefined ? 'bearer' : cookie !== undefined ? 'cookie' : 'none';
  return { caller: await callerBy(c, token, need), presented };
}
