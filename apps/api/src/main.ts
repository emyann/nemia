/**
 * The api's process: its arguments read (`argsOf`: none, a lease beat `[ms]`, or `--no-tick`), `PORT` read (`portOf`), the person's
 * sign-in token file loaded into the environment its sessions inherit where `CLAUDE_CODE_OAUTH_TOKEN` is unset (`loadClaudeToken`) and
 * warned of once where it is near or past its year (`tokenWarningLine`), the app's runtime built from its live layer
 * (`runtime.context()`), and where it listens read off `NEMIA_BIND` and the store's settings (`hostOf`, port.ts: the loopback where
 * unset, another address only on a store marked exposed, `WF_EXPOSED=1`; and a wildcard or public one only acknowledged,
 * `NEMIA_BIND_PUBLIC=1`, `acknowledgedHost`) — each refusal printed and exited with its code. Without `--no-tick` it is the store's
 * daemon, beating its lease at the interval given or `DEFAULT_EVERY_MS` (its passes follow the work, not that interval): it takes
 * the store's lease first (`up`, as the api), so an api refused
 * by another daemon binds no port, then serves the app on that address, writes where it listens into the lease (`holdUrl`, the loopback
 * for a server on every interface: `leaseHostOf`) and ticks on the engine its layer built, under `runMain`: a signal closes the server
 * and lets the lease go, and a lease taken over or a pass that fails ends the process. Its passes are said as `nemia up` says them,
 * through the telemetry the app's layer holds (`telemetryLayer` in `liveOf`, app.ts): the pass is given the app runtime's context whole
 * (`Effect.provideContext`), so its lines go through the same logger every request's does, its spans and its series are exported to the
 * collector `OTEL_EXPORTER_OTLP_ENDPOINT` names, its own series a collector reads by their increase (`STEP_FOLLOWS`) born at zero with
 * the daemon's (`up`'s `series`), each harness's quota asked through the asker the boards read (`daemonQuota`, `QuotaAsker`), so a
 * board open beside it adds no ask, and the hub its layer built (`FeedHub`), which the app's streams of the feed read, the hub of the
 * store's writes (`StoreWrites`), through which a write a handler makes wakes the daemon's loops, and the place its programs ask
 * (`PlaceService`) come with it. The runtime is disposed as the pass ends, however it ends, so the exporters post what
 * they hold once more before the process goes. With `--no-tick` it serves alone, holding nothing. It prints the port the server got:
 * the one asked for, or a free one for `PORT=0`. It keeps an idle connection past the longest its clients pool one (`SERVER_TIMEOUTS`,
 * port.ts), so a client's first call after a pause is answered rather than reset. Refused first (`Conflict`), binding nothing: a
 * checkout's api on a store that runs an install (`trialRefusal`), unless `NEMIA_ON_INSTALLED=1`. The pass ticks in the api's own
 * repository (`repoOf`) — an install's the folder it was built from, none for an address, where it ticks in the folder it runs in — which
 * is the tick's folder alone: no request is placed on it. The daemon's informer holds the requests' reads back from the moment the server
 * listens until the first pass ends, fails or is interrupted, or the daemon's scope closes (`awaitingFirstPass`, `firstPassOver`).
 */
import fs from 'node:fs';
import { serve } from '@hono/node-server';
import { Context, Effect } from 'effect';
import {
  awaitingFirstPass,
  BIND_PUBLIC_VARIABLE,
  Conflict,
  currentRelease,
  firstPassOver,
  holdUrl,
  Informer,
  claudeTokenStatus,
  loadClaudeToken,
  runMain,
  statusCacheFilling,
  runningRelease,
  tokenWarningLine,
  trialRefusal,
  up,
  wfRoot,
} from 'agent-orchestrator';
import { app, runtime } from './app.ts';
import type { Services } from './layer.ts';
import { repoOf } from './server/repo.ts';
import { acknowledgedHost, argsOf, hostOf, leaseHostOf, portOf, SERVER_TIMEOUTS } from './port.ts';
import { STEP_FOLLOWS } from './steps/following.ts';
import { daemonQuota, QuotaAsker } from './gauges/quota.ts';
import { Engine, engineRead, StoreConfig, StoreRoot } from './store.ts';

/** Prints `err`'s message and exits with its code: 2 for a refusal, 1 for anything else. */
function fail(err: unknown): never {
  console.error((err as Error).message ?? String(err));
  return process.exit((err as { exitCode?: number }).exitCode ?? 1);
}

let port: number;
let host: string;
let args: ReturnType<typeof argsOf>;
let e: Engine['Service'];
let asker: QuotaAsker['Service'];
let services: Context.Context<Services>;
const running = runningRelease();
try {
  const trial = trialRefusal(running, currentRelease(wfRoot(process.env)), wfRoot(process.env), process.env);
  if (trial !== null) throw new Conflict({ message: trial });
  args = argsOf(process.argv.slice(2));
  port = portOf(process.env.PORT, args.ticks);
  if (loadClaudeToken(process.env) === 'loaded') {
    const aged = tokenWarningLine(claudeTokenStatus(wfRoot(process.env)));
    if (aged) console.warn(`nemia: warning: ${aged}`);
  }
  services = await runtime.context();
  host = acknowledgedHost(
    hostOf(process.env.NEMIA_BIND, Context.get(services, StoreConfig).exposed),
    process.env[BIND_PUBLIC_VARIABLE] === '1',
  );
  e = Context.get(services, Engine);
  asker = Context.get(services, QuotaAsker);
} catch (err) {
  fail(err);
}

/**
 * Why the app cannot listen on `port`, as a refusal (exit 2) naming the fix: a port in use is another process's, so another `PORT` —
 * `0` for any free one — or that process stopped; any other error is said with its own words beside the same fix.
 */
const unserved = (err: Error & { code?: string }) =>
  Object.assign(
    new Error(
      `api: ${leaseHostOf(host)}:${port} ${err.code === 'EADDRINUSE' ? 'is in use by another process' : `cannot be listened on: ${err.message}`}. ` +
        'Stop what listens there, or give PORT= another port (PORT=0 for any free one), or NEMIA_BIND= an address of this machine (unset for 127.0.0.1).',
    ),
    { exitCode: 2 },
  );

/**
 * The app served on `port`, once it listens, at the port it got, keeping an idle connection as long as its clients do
 * (`SERVER_TIMEOUTS`); the server closed, every connection with it, as the scope closes.
 */
const listening = Effect.acquireRelease(
  Effect.callback<{ server: ReturnType<typeof serve>; port: number }, Error>((resume) => {
    const server = serve({ fetch: app.fetch, port, hostname: host, serverOptions: SERVER_TIMEOUTS }, (info) => {
      console.log(`api listening on http://${host.includes(':') ? `[${host}]` : host}:${info.port}`);
      void Effect.runPromise(Effect.provideContext(statusCacheFilling(), services)).catch(() => undefined);
      resume(Effect.succeed({ server, port: info.port }));
    });
    server.once('error', (err) => resume(Effect.fail(unserved(err))));
  }),
  ({ server }) =>
    Effect.sync(() => {
      server.close();
      if ('closeAllConnections' in server) server.closeAllConnections();
    }),
);

/**
 * The folder the pass ticks in: the api's repository, else, for an api with none (`repoOf`), where it runs, as `tickRun` given none. The
 * tick's alone: a request is placed by its factory (`placeFor`).
 */
const tickedIn = repoOf(process.env, (at) => fs.statSync(at, { throwIfNoEntry: false })?.isDirectory() ?? false, running) ?? process.cwd();

const daemonAsk = daemonQuota(asker, (name) => engineRead('quota', e.quota(name)));
const asked = args;
const informer = Context.get(services, Informer);
if (asked.ticks && informer !== undefined) awaitingFirstPass(informer);
if (!asked.ticks) await Effect.runPromise(Effect.scoped(Effect.andThen(listening, Effect.never))).catch(fail);
else
  await runMain(
    up(e, {
      every: asked.every,
      repo: tickedIn,
      holder: 'api',
      series: [STEP_FOLLOWS],
      quota: (name) => Effect.promise(() => daemonAsk(name)),
      onTaken: () =>
        Effect.map(listening, (served) => void holdUrl(Context.get(services, StoreRoot), `http://${leaseHostOf(host)}:${served.port}`)),
    }).pipe(
      Effect.scoped,
      Effect.provideContext(services),
      Effect.ensuring(informer === undefined ? Effect.void : firstPassOver(informer)),
      Effect.ensuring(runtime.disposeEffect),
    ),
  ).catch(fail);
