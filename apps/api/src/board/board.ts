/**
 * The board's built pages, served by the daemon beside the `Api` on one origin, so a browser that reaches the daemon — on this machine
 * or at a private network's address (`NEMIA_BIND`, port.ts) — reaches the board, and the board reaches `/api` with no proxy and no
 * second port. Host content, not an endpoint of the `Api`: static files are no object kind (`test/served.test.ts` lists the route).
 *
 * The folder is `NEMIA_BOARD_DIR`, else the running install's (or checkout's) `apps/web/dist`, which `npm run build` writes and a
 * release archive carries. A GET of any path outside the api's own (`/api`, `/openapi`, `/mcp`: the api's 404 there, `noRoute`)
 * answers the file it names, else, but under `assets/`, the board's `index.html`, which routes it in the browser. A path that climbs
 * out of the folder, `..` encoded or not, is refused 400; with no board built, a 404 naming the build.
 *
 * The board's build writes a brotli copy (`<file>.br`) and a gzip copy (`<file>.gz`) beside each compressible file
 * (`apps/web/precompressed.ts`). A request that accepts one is answered its bytes as they are, by the q-values of its `Accept-Encoding`
 * (`copyOf`, proved by `apps/api/contracts/board-copy.contract.ts`), with `Content-Encoding`, `Vary: Accept-Encoding`, the file's own type
 * and cache header; Hono's `compress` leaves an answer that has a `Content-Encoding` alone, so the daemon compresses none of them. A file
 * with no copy, or a request that accepts none, is sent as it is, and `compress` treats it as it does the api's own answers. A copy is no
 * page: a path ending `.br` or `.gz` names no file.
 *
 * A page carries no data of the store, so it needs no token, on any store (`needOf`, caller/caller.ts): the page that
 * asks for one must load. The disk is read through what app.ts hands it (`BoardFiles`), as the OpenAPI page's script is: a reader here
 * touches nothing of the machine.
 */
import path from 'node:path';
import { Effect } from 'effect';
import type { Handler } from 'hono';
import { accepts } from 'hono/accepts';
import { runningRelease } from 'agent-orchestrator';
import { BadRequest, NotFound } from 'objects';
import { answered, onPort } from '../caller/index.ts';
import { answeredWith } from '../objects/refused.ts';
import { ApiConfig, type ApiEnv } from '../layer.ts';
import type { Coding, CopyOf, Copies, Weights } from '../../contracts/board-copy.contract.ts';

/** The route the board is served on: every path, after the mount, before the api's 404. */
export const BOARD_ROUTE = '/*';

/** The content type of each kind of file the board's build writes; any other is sent as bytes. */
const TYPES: Readonly<Record<string, string>> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.map': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
};

/** The folder of files the board's build wrote under `root`. */
const DIST = path.join('apps', 'web', 'dist');

/** The board's folder: `NEMIA_BOARD_DIR` where set, else the running code's `apps/web/dist`. */
const boardDirOf = async (c: Parameters<Handler<ApiEnv>>[0]) => {
  const { env, running } = await c.var.runtime.runPromise(Effect.map(ApiConfig, (config) => config));
  const given = env.NEMIA_BOARD_DIR?.trim() ?? '';
  return given !== '' ? path.resolve(given) : path.join((running ?? runningRelease()).root, DIST);
};

/**
 * The file `urlPath` names inside the board's folder, as segments, or null where it climbs out of it: a `..` segment, encoded or not,
 * a backslash, a NUL, or an encoding that does not decode.
 * @param urlPath The request's path, as it came, still encoded.
 */
function segmentsOf(urlPath: string) {
  let decoded: string;
  try {
    decoded = decodeURIComponent(urlPath);
  } catch {
    return null;
  }
  if (decoded.includes('\\') || decoded.includes('\0')) return null;
  const segments = decoded.split('/').filter((segment) => segment !== '' && segment !== '.');
  return segments.includes('..') ? null : segments;
}

/** How the board reads its folder, handed by app.ts: whether a path is a file that can be read, and its bytes. */
export type BoardFiles = {
  readonly isFile: (file: string) => Promise<boolean>;
  readonly read: (file: string) => Promise<Uint8Array<ArrayBuffer>>;
};

/**
 * Which copy of a file answers a request, proved by `apps/api/contracts/board-copy.contract.ts`.
 * @param weights The q-values of the request's `Accept-Encoding` for br, gzip and `*`.
 * @param copies Which copies of the file the board's folder holds.
 */
export const copyOf: CopyOf = (weights, copies) => {
  const own = (q: number | undefined) => q ?? weights.any ?? 0;
  const br = copies.br && own(weights.br) > 0;
  const gzip = copies.gzip && own(weights.gzip) > 0;
  if (br && (!gzip || own(weights.br) >= own(weights.gzip))) return 'br';
  return gzip ? 'gzip' : 'identity';
};

/** The q-values `Accept-Encoding`'s parsed list gives br, gzip and `*`; the first entry of a coding counts. */
const weightsOf = (list: readonly { readonly type: string; readonly q: number }[]) => {
  const q = (type: string) => list.find((accept) => accept.type.toLowerCase() === type)?.q;
  return { br: q('br'), gzip: q('gzip'), any: q('*') } satisfies Weights;
};

/** Whether the last segment of `segments` is a copy's name, `.br` or `.gz`: a copy is never a page. */
const isCopyName = (segments: readonly string[]) => /\.(br|gz)$/i.test(segments.at(-1) ?? '');

/**
 * `file` sent with its type, read afresh: the board's build replaces its files whole, under new names. Its copy answers where the
 * request accepts one, with the file's own type and cache header.
 */
const sent = async (c: Parameters<Handler<ApiEnv>>[0], files: BoardFiles, file: string, cache: string) => {
  const [br, gzip] = await Promise.all([files.isFile(`${file}.br`), files.isFile(`${file}.gz`)]);
  const copies: Copies = { br, gzip };
  const headers: Record<string, string> = {
    'content-type': TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream',
    'cache-control': cache,
  };
  if (!br && !gzip) return c.body(await files.read(file), 200, headers);
  const coding = accepts(c, {
    header: 'Accept-Encoding',
    supports: [],
    default: 'identity',
    match: (list) => copyOf(weightsOf(list), copies),
  }) as Coding;
  headers['vary'] = 'Accept-Encoding';
  if (coding === 'identity') return c.body(await files.read(file), 200, headers);
  headers['content-encoding'] = coding;
  return c.body(await files.read(`${file}${coding === 'br' ? '.br' : '.gz'}`), 200, headers);
};

/**
 * The board's handler over `files`: a file of its folder, its `index.html` for a route of the board's own, or the refusals above.
 * @param files The board's built files, read by path.
 */
export const boardOf = (files: BoardFiles) =>
  (async (c) => {
    const urlPath = c.req.path;
    if (onPort(urlPath) || answered(urlPath)) return c.notFound();
    const segments = segmentsOf(urlPath);
    if (segments === null)
      return answeredWith(
        c,
        new BadRequest({
          message: `${c.req.method} ${urlPath} climbs out of the board's folder: ask for a page or a file of the board, by a path with no '..'.`,
        }),
      );
    const dir = await boardDirOf(c);
    const index = path.join(dir, 'index.html');
    if (!(await files.isFile(index)))
      return answeredWith(
        c,
        new NotFound({
          message: `${c.req.method} ${urlPath} is a page of the board, and no board is built at ${dir}: run \`npm run build\` in the checkout, or set NEMIA_BOARD_DIR to a folder holding the board's built files.`,
        }),
      );
    const file = path.join(dir, ...segments);
    if (segments.length > 0 && !isCopyName(segments) && (await files.isFile(file)))
      return sent(c, files, file, segments[0] === 'assets' ? 'public, max-age=31536000, immutable' : 'no-cache');
    if (segments[0] === 'assets') return c.notFound();
    return sent(c, files, index, 'no-cache');
  }) satisfies Handler<ApiEnv> as Handler<ApiEnv>;
