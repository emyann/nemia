/**
 * What a request needs of a token, by its method and path (apps/api, src/caller/caller.ts, `needOf`): the MCP port always a standing
 * token, one the person minted, held by the person or an agent, never a session's; a route the api serves its answers on (`/api`,
 * `/openapi`), a token of any live kind, on every store, loopback included — no request to them is the person for presenting none — but
 * the three routes a client with no token yet reaches, each named by its method and path: `POST /api/pairings` (a pairing asked), `POST
 * /api/pairings/:id/claim` (a pairing claimed) and `POST /api/links/claim` (a first-visit link claimed), which need none, each judging the
 * secret it is sent; and the board's own pages — every other path, which the daemon serves from the board's built files and which carry
 * no data of the store — none, so that a browser with no token loads the page that asks for one. Whether the store is marked exposed no
 * longer changes what a route needs.
 *
 * Two routes take a credential that is no token, a one-use link's secret (`?link=<secret>`), judged (`link`) in place of one: a file's
 * upload, `POST /api/namespaces/:namespace/files`, so a client with no token sends the one file it was handed the link for; and a
 * factory's export, `GET /api/factories/:name/export`, so it fetches the one export it was handed the link for. The link is judged there
 * alone, before anything else of the request is read, and the caller is then whoever asked for it: it opens no route to a client with
 * none. On every other route a link counts for nothing, and the route needs what it needed.
 *
 * A request that presents a token is judged whatever its route needs (`callerBy`): this function says only what a route needs when none
 * is presented.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { TokenNeed } from 'agent-orchestrator';
import { CLAIM_SEGMENT, LINK_CLAIM_PATH, MCP_PATH, OPEN_METHOD, PAIRINGS_PATH } from '../src/caller/paths.ts';

/** What a route needs of a request that presents no token: a token of some kind, none, or its one-use link judged in place of one. */
export type RouteNeed = TokenNeed | 'link';

/** What a namespace's paths start with. */
const NAMESPACES = '/api/namespaces/';

/** What ends the path a file is uploaded to, after its namespace. */
const FILES = '/files';

/** What the factories' own paths start with. */
const FACTORIES = '/api/factories/';

/** What ends the path a factory is exported from, after its name. */
const EXPORT = '/export';

/** Whether `path` is `root` or a path under it. */
const under = (path: string, root: string) => path === root || path.startsWith(root + '/');

/** Whether `path` is the MCP port's. */
const onPort = (path: string) => under(path, MCP_PATH);

/** Whether `path` is a pairing's claim, `/api/pairings/<id>/claim`, its id one segment that is not empty. */
const pairingClaim = (path: string) => {
  const start = PAIRINGS_PATH.length + 1;
  const end = path.length - CLAIM_SEGMENT.length;
  return path.startsWith(PAIRINGS_PATH + '/') && path.endsWith(CLAIM_SEGMENT) && end > start && !path.slice(start, end).includes('/');
};

/**
 * Whether `method` on `path` is one of the three routes a client with no token yet reaches: a pairing asked, a pairing claimed, a
 * first-visit link claimed. Each judges its own secret, and none answers with the store's data.
 */
const open = (method: string, path: string) =>
  method === OPEN_METHOD && (path === PAIRINGS_PATH || path === LINK_CLAIM_PATH || pairingClaim(path));

/** Whether `method` on `path` uploads a file: `POST /api/namespaces/<namespace>/files`, its namespace one segment that is not empty. */
const uploads = (method: string, path: string) => {
  const end = path.length - FILES.length;
  return (
    method === 'POST' &&
    path.startsWith(NAMESPACES) &&
    path.endsWith(FILES) &&
    end > NAMESPACES.length &&
    !path.slice(NAMESPACES.length, end).includes('/')
  );
};

/** Whether `method` on `path` reads a factory's export: `GET /api/factories/<name>/export`, its name one segment that is not empty. */
const exportsFactory = (method: string, path: string) => {
  const end = path.length - EXPORT.length;
  return (
    method === 'GET' &&
    path.startsWith(FACTORIES) &&
    path.endsWith(EXPORT) &&
    end > FACTORIES.length &&
    !path.slice(FACTORIES.length, end).includes('/')
  );
};

/** Whether `method` on `path` is one of the two routes that take a one-use link in place of a token. */
const takesLink = (method: string, path: string) => uploads(method, path) || exportsFactory(method, path);

/** Whether `method` on `path` is a route the api answers with the store's data or its route table. */
const answered = (method: string, path: string) => !open(method, path) && (under(path, '/api') || under(path, '/openapi'));

const needOfSpec = spec<(method: string, path: string, link: boolean) => RouteNeed>({
  ensures: {
    thePortNeedsAStandingToken: {
      description: 'The MCP port needs a token the person minted, never a session’s',
      condition: ({ input: [, path], output }) => !onPort(path) || output === 'standing',
    },
    everyStoreNeedsATokenForItsData: {
      description:
        'A route the api answers with the store’s data or its route table needs a token, on loopback as when exposed: the pairings listed and a pairing approved among them, and a file’s upload or a factory’s export sent with no link',
      condition: ({ input: [method, path, link], output }) =>
        !answered(method, path) || (link && takesLink(method, path)) || output === 'token',
    },
    anUploadByLinkNeedsItsLink: {
      description: 'A file’s upload sent with an upload link needs that link judged, never none',
      condition: ({ input: [method, path, link], output }) => !(link && uploads(method, path)) || output === 'link',
    },
    anExportByLinkNeedsItsLink: {
      description: 'A factory’s export asked with a link needs that link judged, never none',
      condition: ({ input: [method, path, link], output }) => !(link && exportsFactory(method, path)) || output === 'link',
    },
    aLinkOpensNoOtherRoute: {
      description:
        'A link counts for nothing anywhere but on a file’s upload and a factory’s export, and is asked of no request that presents none',
      condition: ({ input: [method, path, link], output }) => output !== 'link' || (link && takesLink(method, path)),
    },
    anOpenRouteNeedsNone: {
      description:
        'Each of the three routes a client with no token reaches — a pairing asked, a pairing claimed, a link claimed — needs none',
      condition: ({ input: [method, path], output }) => !open(method, path) || output === 'none',
    },
    aBoardPageNeedsNone: {
      description: 'A page of the board, any path neither the port nor the api’s, needs no token',
      condition: ({ input: [method, path], output }) => onPort(path) || answered(method, path) || output === 'none',
    },
  },
});

/** `needOf`'s type, which `src/caller/caller.ts` takes: it then imports nothing of tsverify. */
export type NeedOf = Implementation<typeof needOfSpec>;
