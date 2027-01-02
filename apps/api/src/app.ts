import fs from 'node:fs/promises';
import { Layer, ManagedRuntime } from 'effect';
import { type ErrorHandler, Hono } from 'hono';
import { loadSkills } from '@modelcontextprotocol/server/ext/skills/node';
import { except } from 'hono/combine';
import { compress } from 'hono/compress';
import { etag } from 'hono/etag';
import { HTTPException } from 'hono/http-exception';
import {
  feedHubLayer,
  fileReadsLayer,
  gitPlaceLayer,
  informerLayer,
  NEMIA_SKILLS,
  needsMemoryLayer,
  templateReadingsLayer,
  runningRelease,
  scanFiberLayer,
  stepBringerLayer,
  proposalLinesLayer,
  storeConfigLayer,
  storeWritesLayer,
  telemetryLayer,
  wfRoot,
} from 'agent-orchestrator';
import { BOARD_ROUTE, type BoardFiles, boardOf } from './board/board.ts';
import { writeAudited } from './audit/index.ts';
import { callerGate } from './caller/index.ts';
import { QuotaAsker } from './gauges/index.ts';
import { ApiConfig, type ApiEnv, lookedOnce, ReadMemo, type Services } from './layer.ts';
import { answeredWith, MOUNT, mount, noRoute, refusedAs, SmallPictures } from './objects/index.ts';
import { InternalError } from 'objects';
import { writeGuard } from './guard.ts';
import { openapi, REFERENCE_BUNDLE, referenceOf } from './openapi/index.ts';
import { mcpPort, type PortSkills, SKILLS_CACHE_HINT } from './mcp/index.ts';
import { saidRequest } from './request/request.ts';
import { Followings } from './steps/index.ts';
import { Forgotten } from './server/index.ts';
import { Engine } from './store.ts';
import { UpgradeStarts } from './upgrades/index.ts';

/**
 * What the api answers an error a route on Hono threw: a refusal — the orchestrator's by its tag, the api's own refusal of a session token
 * (`Unauthorized`, caller/caller.ts), an error of `objects`' — as the `Api` answers it (`refusedAs`, objects/refused.ts, the one map), at
 * its class's status (`statusOf`), its Status (a `Conflict`'s `details.users`, a `Forbidden`'s `details.causes`); an
 * `HTTPException` its own response; anything else a 500 `InternalError`, its message, said on stderr — an `Error` carrying `exitCode` 2
 * by hand
 * among them, since only a kind says what a refusal is.
 * @param err What the route threw, of any type.
 * @param c The request's context, which answers it.
 */
export const answerError: ErrorHandler = (err, c) => {
  const refused = refusedAs(err);
  if (refused !== undefined) return answeredWith(c, refused);
  if (err instanceof HTTPException) return err.getResponse();
  console.error(err);
  return answeredWith(c, new InternalError({ message: err.message }));
};

/**
 * Every service the api reads, live, over `env`: the settings read from it on each request (`ApiConfig`), the package's engine (`Engine`)
 * and the store's root and settings, read from `env` (`StoreRoot` and `StoreConfig`, `storeConfigLayer`: `WF_ROOT` and every `WF_`
 * setting), a quota asker with nothing asked yet
 * (`QuotaAsker`), reads that have kept nothing yet (`ReadMemo`), the one permit an upgrade's start is filed under
 * (`UpgradeStarts`), the two turns the small pictures of files are made in (`SmallPictures`), an informer of each run's judgement holding
 * none, which the daemon's passes fill and every request reads (`informerLayer`: one per app, so the store's daemon and the board's
 * reads judge a run once), a memo of each listed proposal's line counts (`proposalLinesLayer`), the steps followed live,
 * none yet (`Followings`), the tokens Forget cleared from a browser, none yet (`Forgotten`), the hub the feed's lines are published to as
 * the process's daemon writes them (`feedHubLayer`), the hub the store's writes are published to, which wakes the daemon's loops as the
 * handlers write (`storeWritesLayer`), the git place (`gitPlaceLayer`), and the memory of the store's machine needs
 * (`needsMemoryLayer`): one per app, which the daemon's sweep fills (`up`, given the app's context in main.ts), its passes read to hold
 * a run on a missing need, and the readiness read and its fixes read and refresh; the one scan of what is beside the store
 * (`scanFiberLayer`), started by a request and ended with the app; and the memory of template readings
 * (`templateReadingsLayer`), one per app too, so the factory controller's passes and the requests check, assemble and render a template
 * once while its files stand; and the memory of the files a reading request reads (`fileReadsLayer`), one per app, each checked by a
 * `stat` in every request, so an edit by hand shows on the next, and what comes with the running code read once. And what names the
 * add-on that brings a step whose script is missing (`stepBringerLayer`), which the daemon's passes ask as they file one.
 *
 * And the process's telemetry (`telemetryLayer`): the line logger every log of the app goes through — each request's among them — and,
 * where `env` names an OTLP collector, the tracer, the exporters and their `Flusher` besides. Held here and not around the process's
 * program, since the handlers run on this runtime and nothing provided around `main.ts`'s program reaches them, and `--no-tick` runs no
 * program of its own; once per process, since `Metric.MetricRegistry`'s default map is shared and a second provider exports every metric
 * twice. Merged last, so a test's own `Logger.layer` given after it still wins.
 * @param env The environment the settings, the store's root and its settings are read from.
 */
export const liveOf = (env: NodeJS.ProcessEnv = process.env) =>
  Layer.mergeAll(
    ApiConfig.layer(env, runningRelease()),
    Engine.live(env),
    storeConfigLayer(env),
    QuotaAsker.live,
    ReadMemo.live,
    UpgradeStarts.live,
    SmallPictures.live,
    informerLayer(),
    proposalLinesLayer(),
    Followings.live,
    Forgotten.live,
    feedHubLayer(),
    storeWritesLayer(),
    gitPlaceLayer,
    needsMemoryLayer(wfRoot(env)),
    scanFiberLayer(env),
    stepBringerLayer,
    templateReadingsLayer().pipe(Layer.provide(storeConfigLayer(env))),
    fileReadsLayer().pipe(Layer.provide(storeConfigLayer(env))),
    telemetryLayer(env),
  );

let bundle: Promise<string> | undefined;
/** The OpenAPI page's viewer script, read from the installed package once and kept: a reread would serve the same file. */
const viewerScript = () => (bundle ??= fs.readFile(REFERENCE_BUNDLE, 'utf8'));

let skills: Promise<PortSkills> | undefined;
/**
 * Nemia's skills as the MCP port serves them: her skills folder (`NEMIA_SKILLS`) read once by the SDK's loader and kept, since it
 * changes only with a release. A folder that does not read fails each request of `/mcp` alone, never the rest of the api, so its
 * rejection is handled here and met again by each request that waits on it.
 */
const nemiaSkills = () => {
  if (skills === undefined) {
    skills = loadSkills(NEMIA_SKILLS, { cacheHint: SKILLS_CACHE_HINT });
    skills.catch(() => undefined);
  }
  return skills;
};

/**
 * Where the files a browser keeps are read (`objects`' `ServedFile`): a run's, which are a step's, those its gate compared, those of the
 * run's base and the pictures its branches changed, and an add-on's picture.
 */
const KEPT_FILE = /^\/api\/(?:runs\/[^/]+\/(?:steps\/[^/]+\/(?:gate\/)?|base\/|changed\/)files\/[^/]+|addons\/[^/]+\/icon)$/;

/** The board's folder read off the disk, afresh on each request: a rebuild is served at once. */
const boardFiles: BoardFiles = {
  isFile: (file) =>
    fs.stat(file).then(
      (stat) => stat.isFile(),
      () => false,
    ),
  read: (file) => fs.readFile(file),
};

/**
 * An api over `layer`, and the runtime its handlers run on (`ManagedRuntime`), built from the layer once, the first time a request or
 * `runtime.context()` needs it, and put on every request before any router is reached (`served`, layer.ts). A service the layer gives
 * twice is the one given last (`Layer.merge`): how a test gives the api an engine, a root or an asker of its own.
 *
 * Hono is the host alone. Every route the api serves is an endpoint of `objects`' `Api`, the one route table, served by the mount
 * (`.all(MOUNT, mount(runtime))`, objects/serve.ts): its body decoded by the endpoint's Schema (a 400 naming the `field`), its handler
 * in the folder of its group (runs/, steps/, decide/, server/, nemia/, workflows/, agents/, skills/, factory/, proposals/, objects/),
 * each calling the package's verbs by type, and a GET answering a `…List` watched on `?watch=true` (watch/watch.ts) and a `Table` where
 * the request accepts one (objects/table.ts). Only the three OpenAPI routes stay outside it: the document, its page and the page's script
 * (openapi/); and the MCP port, `/mcp` (`mcpPort`, mcp/port.ts), a protocol host whose tools call the `Api`'s endpoints through this app's
 * own `fetch`, and which serves Nemia's skills, read here (`nemiaSkills`), mounted before the `Api`. After the mount, a GET of any other
 * path is a page of the board, served from its built files (`boardOf`, board/board.ts, its files read here: `boardFiles`). A path none
 * serves is the api's own 404 (`noRoute`).
 *
 * Every answer of the api itself, the OpenAPI routes, the MCP port and the refusals, and a board file with no build copy, is compressed
 * where the request accepts it (Hono's `compress`, its defaults kept: gzip before deflate, nothing under 1,024 bytes, and no
 * `text/event-stream`, so a watch, the feed and an MCP stream stay live), with `Vary: Accept-Encoding`; a request that accepts none is
 * answered as it is. A board file the build compressed once is answered from its copy where the request accepts one, and `compress`
 * skips it because it already carries a `Content-Encoding` (board/board.ts).
 * A file of a run's, or an add-on's picture, carries the tag of its bytes (Hono's `etag`, on the paths of `KEPT_FILE` alone), so a
 * browser that kept it asks again and is answered 304, with no body, while it is the same.
 * Before any of them, every request says one line and is traced as a server span (`saidRequest`, request/request.ts); a GET looks at each
 * file of the store once until it is answered (`lookedOnce`, layer.ts); who it is from is
 * resolved (`callerGate`, caller/caller.ts: the person with no `Authorization`, an agent's session by the token it presents, a token
 * refused 401 whatever the route); every write is recorded once as it is answered (`writeAudited`, audit/audit.ts); and every write under
 * `/api/` meets the one guard (`writeGuard`, guard.ts: a 403 off the host or the
 * site, a 415 off JSON). A refusal thrown anywhere is answered by the one map (`refusedAs`, objects/refused.ts), at its class's status
 * (`answerError`).
 * @param layer Every service the api reads, as appLayer gives them or a test gives its own.
 */
export function appOf(layer: Layer.Layer<Services>) {
  const runtime = ManagedRuntime.make(layer);
  const app: Hono<ApiEnv> = new Hono<ApiEnv>()
    .use(async (c, next) => {
      c.set('runtime', runtime);
      await next();
    })
    .use(compress())
    .use(saidRequest)
    .use(lookedOnce)
    .use(callerGate)
    .use(writeAudited)
    .use(writeGuard)
    .use(except((c) => !KEPT_FILE.test(c.req.path), etag()))
    .route('/', openapi)
    .route('/', referenceOf(viewerScript))
    .all(
      '/mcp',
      mcpPort(() => app, nemiaSkills()),
    )
    .all(MOUNT, mount(runtime))
    .get(BOARD_ROUTE, boardOf(boardFiles))
    .notFound(noRoute)
    .onError(answerError);
  return { app, runtime };
}

/** The api the process serves (main.ts), over the live services and `process.env`, and its runtime. */
export const { app, runtime } = appOf(liveOf());
