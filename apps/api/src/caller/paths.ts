/** The paths the caller gate judges by, read by the gate (`caller.ts`) and its contract (`contracts/token-need.contract.ts`). */

/** The MCP port's path: it and every path under it need a standing token, one the person minted. */
export const MCP_PATH = '/mcp';

/**
 * The pairings' path (`src/pairing/pairing.ts`): `POST` on it asks for a pairing, and `POST` on `<it>/<id>/claim` claims one with the
 * secret it was answered, each with no token. Every other route on it or under it, the person's list and approval among them, needs one.
 */
export const PAIRINGS_PATH = '/api/pairings';

/** The last segment of a pairing's claim, `POST /api/pairings/:id/claim`. */
export const CLAIM_SEGMENT = '/claim';

/** Where the browser that opens a first-visit link claims it, `POST`, with no token (`src/pairing/pairing.ts`). */
export const LINK_CLAIM_PATH = '/api/links/claim';

/** What a namespace's paths start with. */
export const NAMESPACES_PREFIX = '/api/namespaces/';

/** What ends the path a file is uploaded to, after its namespace: `POST /api/namespaces/:namespace/files` (`src/files/files.ts`). */
export const FILES_SEGMENT = '/files';

/** What the factories' own paths start with. */
export const FACTORIES_PREFIX = '/api/factories/';

/** What ends the path a factory is exported from, after its name: `GET /api/factories/:name/export` (`src/factory/factories.ts`). */
export const EXPORT_SEGMENT = '/export';

/** The query's key a one-use link's secret is sent under, on the two routes that take one: a file's upload and a factory's export. */
export const LINK_KEY = 'link';

/** The one method the routes that need no token are reached by: each is a write that judges the secret its body sends. */
export const OPEN_METHOD = 'POST';
