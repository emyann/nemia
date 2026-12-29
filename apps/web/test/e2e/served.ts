/**
 * A store served for a browser to open, as a worker of `npm run e2e` (worker.ts) and `npm run board:serve` (serve.ts) each serve one of
 * their own: seeded (`seedStore`), behind an api on a free port that ticks nothing and a `vite preview` of a built app on another
 * (`serveStore`), never on :8787 or :5173. Every api route asks for a token, loopback too: the seed keeps one of the person's
 * (`SEAT_TOKEN`), which each browser context a page opens on the seat is given as the board's cookie (`seated`). The servers started
 * are kept here (`servers`), and stopped by the handles kept, never by a name: at once on the way out (`cleanUp`, `stopOnTheWayOut`),
 * or waited for (`stopServers`).
 */
import { spawn, type ChildProcess } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  arrivalLine,
  attachedFiles,
  DRAFT_TRANSCRIPT,
  FACTORIES,
  QUOTA,
  SAYING,
  seed,
  seedCheckout,
  seedDiamond,
  seedFactories,
  seedFolder,
  seedInbox,
  seedQueue,
  seedQuota,
  seedWorkflows,
  WORKFLOWS,
} from './seed.ts';
import type { BrowserContext } from 'playwright';
import { TOKEN_COOKIE } from 'objects';
import { allowBare, UNWALLED } from 'test-kit/unwalled';
import { QUOTA_ASKS_MS } from './board.ts';
import {
  API,
  apiEnv,
  fromNodeModules,
  heard,
  plain,
  seatToken,
  setApiEnv,
  setSeatToken,
  setStore,
  standingPass,
  statusPass,
  store,
  storeServers,
  storeSessionTokenAt,
  storeStandingTokenAt,
  storeTakenUp,
  WEB,
} from './world.ts';

/** How long a server has to say where it listens. */
const START_MS = 30_000;

/**
 * The api's entry as the e2e serves it (`served-api.ts`): the api's own `main.ts` with the run controller's pass taken before each list of
 * runs, since the api ticks nothing here.
 */
const SERVING = path.join(import.meta.dirname, 'served-api.ts');

/** How long a server told to stop has to go before it is killed. */
const STOP_MS = 10_000;

/** Where a served store is reached, filled in as its servers say where they listen: the api's port, and the app's address. */
export type Served = { apiPort?: string; base?: string };

export const servers: Array<{ name: string; child: ChildProcess; output: () => string }> = [];

/**
 * Each line written to the say file `file`, kept as JSON where it parses and handed to `onLine` once kept, as the session's holder reads
 * the words said to it: polled, and unreferenced, so it keeps nothing alive; it goes with the store.
 */
function heardOn(file: string, onLine: (line: unknown) => void = () => {}) {
  let read = 0;
  fs.watchFile(file, { interval: 50, persistent: false }, () => {
    const text = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
    if (text.length < read) read = 0;
    const end = text.lastIndexOf('\n') + 1;
    for (const line of text
      .slice(read, end)
      .split('\n')
      .filter((l) => l.trim())) {
      let got: unknown = line;
      try {
        got = JSON.parse(line);
      } catch {}
      heard.push(got);
      onLine(got);
    }
    read = Math.max(read, end);
  });
}

/** Stop both servers and remove the store. Idempotent: `exit` runs it again after a signal did. */
export function cleanUp() {
  for (const { child } of servers) {
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGTERM');
  }
  if (store) {
    if (fs.existsSync(store)) {
      for (const entry of fs.readdirSync(store, { recursive: true, withFileTypes: true }))
        if (entry.isDirectory()) fs.chmodSync(path.join(entry.parentPath, entry.name), 0o755);
      fs.chmodSync(store, 0o755);
    }
    fs.rmSync(store, { recursive: true, force: true });
  }
  setStore(undefined);
}

/**
 * Has this process stop its servers and remove its store on its way out: on exit, and on a signal, which it then exits on with 128 + the
 * signal's number, saying `who` is stopping them.
 */
export function stopOnTheWayOut(who: string) {
  process.on('exit', cleanUp);
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) {
    process.on(signal, () => {
      console.error(`\n${who}: ${signal} — stopping the servers`);
      cleanUp();
      process.exit(128 + os.constants.signals[signal]);
    });
  }
}

/**
 * Start `node <args>` and resolve with what `listening` captures from its output, once it prints it. Rejects when the server exits or
 * cannot start before that, or says nothing within `START_MS`; a server that dies after is seen as failed requests.
 */
function startServer(name: string, args: string[], cwd: string, env: NodeJS.ProcessEnv, listening: RegExp) {
  const child = spawn(process.execPath, args, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let raw = '';
  const output = () => plain(raw);
  servers.push({ name, child, output });
  return new Promise((resolve, reject) => {
    const fail = (why: string) => {
      clearTimeout(timer);
      reject(new Error(`${name} ${why}. What it printed:\n${output() || '(nothing)'}`));
    };
    const timer = setTimeout(() => fail(`did not say where it listens within ${START_MS / 1000} s`), START_MS);
    const read = (chunk: Buffer) => {
      raw += chunk.toString();
      const m = listening.exec(output());
      if (m) {
        clearTimeout(timer);
        resolve(m[1]);
      }
    };
    child.stdout.on('data', read);
    child.stderr.on('data', read);
    child.on('exit', (code, signal) => fail(`exited (${signal ?? `code ${code}`}) before it was listening`));
    child.on('error', (err) => fail(`could not start: ${err.message}`));
  }) satisfies Promise<string>;
}

/** A line of the api's that says it answered a request 5xx: `12:27:34  GET /api/runs 500 3ms`. */
const ANSWERED_5XX = / \/\S* 5\d\d /;

/** How many lines of what a server printed are shown from its end, and on each side of a request it failed. */
const SHOWN = 15;

/**
 * What a failure shows of a server's `lines`: the last ones, and before them each request answered 5xx with the lines about it, since a
 * page can go on for more than `SHOWN` lines after the request it fails for. A gap is a line of its own.
 * @param lines What the server printed.
 */
export const shownOf = (lines: readonly string[]) => {
  const failed = lines.flatMap((line, at) => (ANSWERED_5XX.test(line) ? [at] : []));
  const shown = lines.flatMap((_, at) => (at >= lines.length - SHOWN || failed.some((bad) => Math.abs(at - bad) <= SHOWN) ? [at] : []));
  return shown.flatMap((at, n) => (n > 0 && shown[n - 1] !== at - 1 ? ['…', lines[at]] : [lines[at]]));
};

/** What each server printed that a failure shows (`shownOf`). */
export const tails = () =>
  servers
    .map(({ name, output }) => {
      const tail = shownOf(output().trimEnd().split('\n')).join('\n    ');
      return tail ? `\n\n  ${name} printed:\n    ${tail}` : '';
    })
    .join('');

/** The name the person's token the seed keeps is kept under: the token each browser context is given (`seated`). */
export const SEAT_TOKEN = 'e2e-board';

/**
 * A standing token minted on the store `root` under `name`, its record written by hand as the package's token store writes it
 * (`mintStandingToken`): its name, when it was minted, the user it signs in and who minted it, kept by the sha-256 of the token.
 * `asFile` drops it as a store of before the keyspace kept one, `person-tokens/<digest>.json`, readable by its owner alone, which the
 * seed's take-up (`storeTakenUp`) imports; else it is planted as its row of the store's standing tokens, which a page takes back by its
 * name (`dropStoredStandingToken`). The web imports no package. Answers the token, which the store keeps only the digest of.
 * @param root The store's root folder.
 * @param name The token's name.
 * @param user The user it signs in; `owner` left out.
 * @param asFile Whether it is dropped as a file of before rather than planted as a record.
 * @param expiresAt When it expires, an ISO 8601 time; left out, it never does.
 */
export function mintStandingToken(root: string, name: string, user = 'owner', asFile = false, expiresAt?: string) {
  const token = crypto.randomBytes(32).toString('base64url');
  const digest = crypto.createHash('sha256').update(token).digest('hex');
  const record = JSON.stringify({
    name,
    createdAt: new Date().toISOString(),
    ...(expiresAt ? { expiresAt } : {}),
    user,
    mintedBy: 'owner',
  });
  if (!asFile) {
    storeStandingTokenAt(root, token, JSON.parse(record));
    return token;
  }
  const dir = path.join(root, 'person-tokens');
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  fs.writeFileSync(path.join(dir, `${digest}.json`), `${record}\n`, { mode: 0o600 });
  return token;
}

/**
 * A session's token for the step `step` of the run `run`, whose engine task `task` has not settled, planted on the store `root` at
 * as its row of the store's session tokens, so a call under it is the agent's session's, judged by the roles bound to the agent. Answers
 * the token, which a page takes back (`dropStoredSessionToken`).
 * @param root The store's root folder.
 * @param record The agent, its factory, and the run, step and task the session is of.
 */
export function mintSessionToken(
  root: string,
  record: { agent: string; factory: string | null; run: string | null; step: string | null; task: string },
) {
  const token = crypto.randomBytes(32).toString('base64url');
  storeSessionTokenAt(root, token, { ...record, holds: 'agent', asks: false, workflow: 'build', attempt: 1 });
  return { token };
}

/**
 * `context` given the seat's token (`seatToken`) as the cookie the api keeps a browser's token in (`TOKEN_COOKIE`), HttpOnly on `/` of
 * the host `base` is on, as the api sets it on a sign-in, before any page of it loads: every read of the board, and every request a page
 * makes through it (`page.request`, `fetch` in the page), presents the person's token. A context meant to meet the token page is never
 * given it. Refuses where no store was seeded.
 */
export async function seated(context: BrowserContext, base: string) {
  if (seatToken === undefined) throw new Error('no store is seeded, so there is no token to give a browser: seed one (seedStore) first');
  await context.addCookies([
    { name: TOKEN_COOKIE, value: seatToken, domain: new URL(base).hostname, path: '/', httpOnly: true, sameSite: 'Strict' },
  ]);
  return context;
}

/** The headers a request made from Node to the seat presents: the seat's token as its bearer (`seatToken`). */
export const bearer = () => {
  if (seatToken === undefined) throw new Error('no store is seeded, so there is no token to present: seed one (seedStore) first');
  return { authorization: `Bearer ${seatToken}` } satisfies Record<string, string>;
};

/**
 * Seeds `root`, an empty directory, as the pages read it. The seed writes the diamond after the checkout's files, which its base commits;
 * then the run with no repository anywhere in it, newest of them all; then the feed, over every journal the seed wrote, each journal
 * opening with the filing the api reads off its task's view; and last a token of the person's (`SEAT_TOKEN`), kept for the browsers.
 * Refuses a directory that is not empty: it may be another worker's store, or a person's.
 */
function seedStore(root: string) {
  if (!fs.existsSync(root) || fs.readdirSync(root).length)
    throw new Error(`a store is seeded in an empty directory of its own, and ${root} is not one: whoever serves it makes one`);
  setStore(root);
  seed(root);
  const checkout = path.join(root, 'checkout');
  seedCheckout(checkout, path.join(API, 'test', 'fixtures', 'mcp-server.ts'));
  seedWorkflows(checkout, root);
  seedInbox(root, checkout);
  seedQueue(root, checkout);
  seedQuota(root);
  seedDiamond(checkout, root);
  seedFolder(root);
  seedFactories(root, checkout);
  setSeatToken(mintStandingToken(root, SEAT_TOKEN, 'owner', true));
}

/**
 * The Claude Code the api's engine's sessions run (`AE_CLAUDE_EXECUTABLE`, `apiEnvOf`) is a `claude` of the store's own, so the pages are
 * about the store, not about the sessions on this machine. It is on no PATH the api has, nor in the store's tools folder: the readiness
 * read finds no harness installed on a fresh seed, so Setup asks which to activate. It answers the api's usage control request too
 * (quota.ts), which the runtime asks through the Agent SDK: anything whose first argument is a flag — the SDK's argv, never matched here,
 * since it is the SDK's to change — it hands to the api's own stand-in Claude Code, which answers the SDK as Claude Code does from the
 * store's answer (QUOTA.file) under the request's own id, and waits on its stdin as Claude Code does. With no answer in the store it ends
 * as a claude that cannot answer would, before the stand-in is reached. Another of Claude Code's verbs is a bare word, and ends well
 * having said nothing. Returns the directory it is in.
 */
function fakeClaude(root: string) {
  const bin = path.join(root, 'bin');
  fs.mkdirSync(bin);
  const answer = path.join(root, QUOTA.file);
  const mode = path.join(bin, 'usage-mode');
  const calls = path.join(bin, 'calls');
  fs.writeFileSync(mode, 'answer');
  fs.writeFileSync(calls, '');
  const standIn = path.join(API, 'test', 'fixtures', 'stand-in-claude.ts');
  fs.writeFileSync(
    path.join(bin, 'claude'),
    [
      '#!/bin/sh',
      'case "$1" in',
      "  -*|'')",
      `    if [ ! -f "${answer}" ]; then echo 'claude: not signed in, the e2e took its answer away' >&2; exit 1; fi`,
      `    STANDIN_ANSWER="${answer}" STANDIN_MODE="${mode}" STANDIN_CALLS="${calls}" exec node "${standIn}" "$@" ;;`,
      'esac',
      'exit 0',
      '',
    ].join('\n'),
    { mode: 0o755 },
  );
  return bin;
}

/** `pathValue` (a PATH) without each folder that holds `program`, every other folder kept in its order. */
const withoutProgram = (pathValue: string, program: string) =>
  pathValue
    .split(path.delimiter)
    .filter((dir) => dir === '' || !fs.existsSync(path.join(dir, program)))
    .join(path.delimiter);

/**
 * The folder the worker's api lists folder names under (`WF_FOLDER_ROOTS`), beside the store `root` and outside it, so the welcome's
 * volume step lists what a page plants there.
 * @param root The worker's store.
 */
const folderRootOf = (root: string) => `${root}-folders`;

/**
 * The api's environment over `root`: Claude Code's transcripts are in the store (CLAUDE_CONFIG_DIR), where the engine reads a session's
 * conversation, never from this machine's.
 */
export const apiEnvOf = (root: string, bin: string) =>
  ({
    ...process.env,
    PORT: '0',
    WF_ROOT: root,
    /** The folders the person's folder listing reads: a scratch folder beside the store, never inside it, which the listing refuses. */
    WF_FOLDER_ROOTS: folderRootOf(root),
    /** The e2e's starts are made in its scratch checkout, which no factory of its store holds: they go to the default factory. */
    WF_DEFAULT_FACTORY_STARTS: '1',
    /** The folder the api's tick works in; a request is placed by its factory alone, the checkout read through FACTORIES' `hiring`. */
    HKB_REPO: path.join(root, 'checkout'),
    CLAUDE_CONFIG_DIR: path.join(root, 'claude'),
    /** The quota asked of the e2e's claude on every read, so the quota page reads the answer it has just written. */
    HKB_QUOTA_KEEP_MS: '0',
    /**
     * Asked again at once after an answer the usage service gave nothing for: the page that draws one reads the good answer it puts
     * back.
     */
    HKB_QUOTA_BACKOFF_MS: '0',
    /** Each read waits for its own ask, however slow: at a keep of 0 no other ask answers it. */
    HKB_QUOTA_WAIT_MS: String(QUOTA_ASKS_MS),
    /** No collector, whatever the shell names: an api served for a test or a look exports nothing (`otlpOf` reads `''` as none). */
    OTEL_EXPORTER_OTLP_ENDPOINT: '',
    /**
     * No bind, whatever a server's unit sets: the api listens on the loopback, where `startServer` reads its address, as every test seat's
     * does (`SERVING_VARIABLES`, packages/agent-orchestrator/src/config/config.store.ts). The web app imports no package, so it is
     * named here.
     */
    NEMIA_BIND: '',
    /** Nor is the store marked exposed, by the same rule; a seat that wants one lays it over this (`serveExposed`). */
    WF_EXPOSED: '',
    /** Nor does it declare a name it is served at, by the same rule. */
    WF_SERVED_NAMES: '',
    /**
     * This machine's PATH without a folder that holds a `claude`, the store's or one installed here: the readiness read checks a harness
     * installed by finding its program on PATH, and a fresh seed has none. `UNWALLED` first, as every other test seat has it: the machine
     * makes no wall on any host, so with the store's bare allowed the board says Bare everywhere.
     */
    PATH: [UNWALLED, withoutProgram(process.env.PATH ?? '', 'claude')].join(path.delimiter),
    /**
     * The store's `claude` is the Claude Code the engine's sessions run, as the engine's environment names one: the quota asks the one a
     * job runs, never a `claude` on PATH, so without it the Agent SDK's own would answer the quota pages.
     */
    AE_CLAUDE_EXECUTABLE: path.join(bin, 'claude'),
  }) satisfies NodeJS.ProcessEnv;

/**
 * Stops every server started here by the handle kept, and resolves once each is gone: sent SIGTERM, and SIGKILL when it is still there
 * `STOP_MS` later. The list is emptied, so servers started after are the only ones kept.
 */
export async function stopServers() {
  const stopping = servers.splice(0).map(
    ({ child }) =>
      new Promise<void>((resolve) => {
        if (child.exitCode !== null || child.signalCode !== null) return resolve();
        const kill = setTimeout(() => child.kill('SIGKILL'), STOP_MS);
        child.once('exit', () => {
          clearTimeout(kill);
          resolve();
        });
        child.kill('SIGTERM');
      }),
  );
  await Promise.all(stopping);
}

/**
 * Starts the api over the store the environment names (`apiEnv`), ticking nothing, and `vite preview` of the built app proxying `/api`
 * to it, each on a free port, and fills `seat` in as each says where it listens, answering both once they do. The app served is the
 * one built into `dist`, or into the web app's own `dist/` when none is given. Each preview passes `--bypass-lock`: Vite 8.4 refuses a
 * second preview of the same project, and every worker of the e2e runs its own.
 */
export async function startServers(seat: Served, dist?: string) {
  const vite = fromNodeModules(path.join('vite-plus', 'bin', 'vp'));
  seat.apiPort = await startServer('the api', [SERVING, '--no-tick'], API, apiEnv, /api listening on http:\/\/127\.0\.0\.1:(\d+)/);
  seat.base = await startServer(
    'vite preview',
    [vite, 'preview', '--bypass-lock', '--port', '0', '--host', '127.0.0.1', ...(dist ? ['--outDir', dist] : [])],
    WEB,
    { ...process.env, HKB_API_URL: `http://127.0.0.1:${seat.apiPort}` },
    /Local:\s+(http:\/\/[^\s/]+)/,
  );
  return { apiPort: seat.apiPort, base: seat.base } satisfies Required<Served>;
}

/**
 * A second seat on the worker's store: an api of its own that ticks nothing, started now over the api's environment with `env` laid over
 * it, so what it reads at its start (its first sweep of the machine's needs among them) is read afresh, and a `vite preview` of the built
 * app proxying `/api` to it, each on a free port. `name` says which seat in what the servers print. Answers the app's address, and
 * `stop`, which ends both and waits for them, leaving the worker's own servers running: a page that starts one stops it before it ends.
 */
export async function serveSeat(name: string, env: NodeJS.ProcessEnv = {}) {
  const vite = fromNodeModules(path.join('vite-plus', 'bin', 'vp'));
  const from = servers.length;
  const stop = async () => {
    const own = servers.splice(from, 2);
    await Promise.all(
      own.map(
        ({ child }) =>
          new Promise<void>((resolve) => {
            if (child.exitCode !== null || child.signalCode !== null) return resolve();
            const kill = setTimeout(() => child.kill('SIGKILL'), STOP_MS);
            child.once('exit', () => {
              clearTimeout(kill);
              resolve();
            });
            child.kill('SIGTERM');
          }),
      ),
    );
  };
  try {
    const apiPort = await startServer(
      `the ${name} api`,
      [SERVING, '--no-tick'],
      API,
      { ...apiEnv, ...env },
      /api listening on http:\/\/127\.0\.0\.1:(\d+)/,
    );
    const base = await startServer(
      `the ${name} vite preview`,
      [vite, 'preview', '--bypass-lock', '--port', '0', '--host', '127.0.0.1'],
      WEB,
      { ...process.env, HKB_API_URL: `http://127.0.0.1:${apiPort}` },
      /Local:\s+(http:\/\/[^\s/]+)/,
    );
    return { base, stop } satisfies { base: string; stop: () => Promise<void> };
  } catch (err) {
    await stop();
    throw err;
  }
}

/** A second seat (`serveSeat`) marked exposed (`WF_EXPOSED=1`), as an install bound beyond its machine serves it. */
export const serveExposed = () => serveSeat('exposed', { WF_EXPOSED: '1' }) satisfies Promise<{ base: string; stop: () => Promise<void> }>;

/**
 * Seeds `root`, an empty directory, and serves it (`startServers`). draft's say file (SAYING) is read, standing in for its holder,
 * before the api can be asked to say anything into it, and each arrival is written into draft's transcript, as a working session does
 * when it reads the words between calls. Before the api starts, a pass reads where the runs' branches stand (`standingPass`), as the
 * tick would, and every kind's files the seed wrote as a store before the keyspace — cards, tries and tokens — are taken up
 * into it (`storeTakenUp`), so the store a worker prints before its first page (`fingerprint`) is the one its pages read and put back,
 * not files the first read moves.
 */
export async function serveStore(root: string, seat: Served, dist?: string) {
  seedStore(root);
  fs.mkdirSync(folderRootOf(root), { recursive: true });
  const bin = fakeClaude(root);
  const draftTranscript = path.join(root, DRAFT_TRANSCRIPT);
  heardOn(attachedFiles(root, `ae/${SAYING.run}-${SAYING.step}/1`).say, (line) => {
    const { text } = (line ?? {}) as { text?: unknown };
    if (typeof text === 'string') fs.appendFileSync(draftTranscript, arrivalLine(text, new Date().toISOString()));
  });
  allowBare(root);
  setApiEnv(apiEnvOf(root, bin));
  standingPass();
  statusPass();
  storeTakenUp();
  storeServers(FACTORIES.hiring.name, { [WORKFLOWS.good.agent.mcp]: { type: 'http', url: 'https://fixture.example/mcp' } });
  return startServers(seat, dist);
}
