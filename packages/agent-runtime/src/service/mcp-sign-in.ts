/**
 * The engine's `mcpSignIn`, `mcpSignInState`, `mcpSignInCallback` and `mcpSignOut`: a remote MCP server signed in to from a page a
 * person holds open, and signed out of. None of them touches a task, and nothing of them is journalled.
 *
 * A server signs in by one of two roads, chosen from what its provider advertises (`routeOf`): by a **code** the person types at the
 * provider (`device`, RFC 8628), which this engine polls for and then holds the token of (`mcp-token.ts`), giving each session a
 * `headersHelper` that reads it; or by the **browser** (`browser`), Claude Code's own sign-in, whose redirect the person
 * pastes back when their browser runs elsewhere (`mcpSignInCallback`) and which Claude Code files in its own store
 * (`harness/mcp-sign-in.ts`). The token, the device code and a pasted address are in no refusal, no log and no journal.
 *
 * A sign-in is an interactive hold, in this engine's memory until the server reads `connected`, the person cancels it
 * (`mcpSignOut`) or its time passes: a device sign-in one per server name, a browser one per callback port, since the Claude Code
 * child itself listens on that port. Nothing reads the hold on a pass: an engine that restarts while the person is at the provider has
 * forgotten it, its state reads `none`, and they press Sign in again.
 */
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { Effect, Schema } from 'effect';
import {
  claudeCli,
  claudeExecutableOf,
  claudeMcpSignIn,
  clearSignIn,
  SIGN_IN_FOLDER,
  SIGN_IN_MS,
  type McpCli,
  type McpSignInAsk,
  type McpSignInSession,
} from '../harness/mcp-sign-in.ts';
import { deviceCodeOf, pollOnce, routeOf, type DeviceCode, type SignInRoute } from '../harness/mcp-device.ts';
import { dropToken, holdToken } from '../harness/mcp-token.ts';
import { givesAuthorization } from '../harness/mcp.ts';
import type { RemoteMcpServer } from '../harness/seam.ts';
import { serversNow, unansweredWords, type Secrets } from '../harness/secret-env.ts';
import { verbHarnessOf, type HarnessDeclared } from '../harness/declaration.ts';
import { REFUSAL_REASONS, type RefusalReason } from '../core/refusal-reasons.ts';
import { callbackRefusal, pastedOf, redirectOf, redirectUriOf, type CallbackRefusal } from '../harness/mcp-callback.ts';
import { mcpStateRefusal, type HarnessConfig } from './options.ts';
import { declaredOf } from './verb-harness.ts';
import { SIGN_OUT_ENDS, signInMove, type SignInEvent, type SignInWord } from './sign-in-machine.ts';

/**
 * A sign-in or sign-out this engine will not make, and why: `reason` is one of the runtime's closed words (`REFUSAL_REASONS`).
 * `Held` says a sign-in already waits on the callback port — another's sign-in, or this server's own — or a sign-in by a code already
 * waits for this server, which passes once that one settles or expires; `NoneWaiting` and the callback words say why a pasted
 * callback was refused (`mcpSignInCallback`); every other reason is the ask's own.
 */
export class McpSignInRefused extends Schema.TaggedError<McpSignInRefused>()('McpSignInRefused', {
  message: Schema.String,
  reason: Schema.Literals(REFUSAL_REASONS),
}) {}

/** The words of a refused callback for the server `name`, whose sign-in waits on `port`: each names what to paste instead. */
const callbackWords = (name: string, port: number, why: CallbackRefusal) => {
  const redirect = redirectUriOf(port);
  switch (why) {
    case 'Unreadable':
      return `what was pasted for \`${name}\` is no address. Paste the whole address your browser was sent to after you approved, starting ${redirect}.`;
    case 'Elsewhere':
      return `what was pasted for \`${name}\` is not the address its sign-in sends the browser back to. Paste the address your browser was sent to after you approved, starting ${redirect}.`;
    case 'Denied':
      return `the address pasted for \`${name}\` says the sign-in was refused at the provider. Sign in again, and approve the app there.`;
    case 'NoCode':
      return `the address pasted for \`${name}\` carries no \`code\`. Paste the whole address your browser was sent to after you approved, query included.`;
    case 'NoState':
      return `the address pasted for \`${name}\` carries no \`state\`. Paste the whole address your browser was sent to after you approved, query included.`;
  }
};

/** The refusal of a callback pasted for `name` where no sign-in to it waits. */
const noneWaiting = (name: string) =>
  new McpSignInRefused({
    message: `no sign-in to \`${name}\` waits on this engine, so there is nothing to complete. Sign in again, approve in your browser, then paste the address it lands on.`,
    reason: 'NoneWaiting',
  });

/**
 * Why the address `url`, pasted for `name`, completes no sign-in, or `undefined` where it is handed on: no sign-in to `name` waits
 * (`port` undefined), or `callbackRefusal` refuses it against the redirect of the one waiting on `port`. The address is in no refusal.
 * The real verb and the stand-in's judge by this one function.
 * @param name The name of the server the address was pasted for.
 * @param port The callback port of the sign-in waiting for `name`, or undefined where none waits.
 * @param url The address pasted.
 */
export const callbackRefused = (name: string, port: number | undefined, url: string) => {
  if (port === undefined) return noneWaiting(name);
  const why = callbackRefusal(pastedOf(url), redirectOf(port));
  return why === undefined ? undefined : new McpSignInRefused({ message: callbackWords(name, port, why), reason: why });
};

/**
 * What a sign-in answers at once, and what its state keeps while it waits: by a code, the code to type, the provider's page to type it
 * at, and when it stops being good (`device`); or by the browser, the address to open and when the sign-in stops waiting (`browser`).
 */
export type McpSignInStarted =
  | { readonly route: 'device'; readonly userCode: string; readonly verificationUri: string; readonly until: string }
  | { readonly route: 'browser'; readonly authUrl: string; readonly until: string };

/**
 * A server's sign-in as this engine holds it: its word, when a waiting one stops waiting, why a failed one failed, and, while one
 * waits, what it answered when it started (`started`), so a page opened later draws it again.
 */
export type McpSignInState = {
  readonly state: SignInWord;
  readonly until?: string;
  readonly why?: string;
  readonly started?: McpSignInStarted;
};

/** How a sign-out ended: a waiting sign-in was `cancelled`, or what was held of a finished one was removed (`signed-out`). */
export type McpSignedOut = { readonly ended: (typeof SIGN_OUT_ENDS)[SignInWord] };

type Held = {
  readonly name: string;
  readonly key: string;
  readonly session: McpSignInSession;
  readonly until: string;
  readonly started: McpSignInStarted;
};

/** A sign-in by a code, waiting: ended by `abort`, which a cancel and a settle both fire. */
type DeviceHold = { readonly abort: AbortController; readonly started: McpSignInStarted };

/** How a waiting sign-in ended: the event its session or poll says, and why where it failed or ran out. */
type Settling = Extract<SignInEvent, 'connected' | 'failed' | 'expired'>;

/**
 * `held` watched until it settles: `connected` or `failed` as its session says, or `expired` once `withinMs` passes with neither.
 * Whichever comes first is said once; `settle` ignores a hold already let go.
 */
const watched = (held: Held, withinMs: number, settle: (event: Settling, why?: string) => void) => {
  const timer = setTimeout(() => settle('expired', `no sign-in was approved by ${held.until}`), withinMs);
  timer.unref();
  void held.session.settled.then(
    (s) => {
      clearTimeout(timer);
      if (s.connected) settle('connected');
      else settle('failed', s.why);
    },
    (e: unknown) => {
      clearTimeout(timer);
      settle('failed', (e as Error).message);
    },
  );
};

/**
 * The seams a test gives: in place of Claude Code, the CLI child and the held session; the sign-in's bound; in place of reading the
 * provider's metadata, the road; and `pace`, which scales every wait of a code's poll (1 by default), so a test waits a few
 * milliseconds for what the provider asks seconds for.
 */
type SignInSeams = {
  readonly cli?: McpCli;
  readonly ask?: McpSignInAsk;
  readonly withinMs?: number;
  readonly route?: (server: RemoteMcpServer) => Promise<SignInRoute>;
  readonly pace?: number;
};

/**
 * The key a server's sign-in is kept under: its name, and the harness folder it runs under where there is one, so two callers'
 * same-named servers are two sign-ins. A name holds no `|`, so the key is read back whole.
 * @param name The name the server is recorded under.
 * @param folder The harness folder of the caller the server is recorded for, or undefined for the engine's own.
 */
export const signInKeyOf = (name: string, folder: string | undefined) => (folder === undefined ? name : `${folder}|${name}`);

/** The server a sign-in or sign-out may be asked of, or why not: a remote server with an OAuth client. */
const signInRefusal = (name: unknown, server: unknown) => {
  if (typeof name !== 'string' || !/^[\w-]+$/.test(name)) {
    return `takes a server's name, letters, digits, - and _; it was handed ${JSON.stringify(name)}.`;
  }
  const refused = mcpStateRefusal({ [name]: server });
  if (refused) return refused;
  const oauth = (server as RemoteMcpServer).oauth;
  if (oauth === undefined || typeof oauth.clientId !== 'string') return noClient(name);
  return undefined;
};

/** Why the server `name` cannot be signed in to: it names no OAuth client. */
const noClient = (name: string) =>
  `\`${name}\` names no OAuth client, and a sign-in is made through one. Give it \`oauth: { "clientId": "…" }\`, as its app is registered.`;

/**
 * Why a sign-in or sign-out of the server `name` is refused before anything is asked, by the check that refused: a name, a shape or a
 * missing client is a `BadArgument`, an engine with no Claude Code harness `Unsupported`; undefined where nothing refuses.
 * @param name The name the server is recorded under.
 * @param server The server as recorded.
 * @param noClaude Why the engine's harnesses cannot sign in, or undefined where one can.
 */
const signInRefused = (name: unknown, server: unknown, noClaude: () => string | undefined) => {
  const malformed = signInRefusal(name, server);
  if (malformed !== undefined) return { message: malformed, reason: 'BadArgument' } as const;
  const unsupported = noClaude();
  return unsupported === undefined ? undefined : ({ message: unsupported, reason: 'Unsupported' } as const);
};

/** Why the server `name` is not signed in to: its `Authorization` header is its sign-in, and another would never be read. */
const authorizedByHeader = (name: string) =>
  `\`${name}\` is given its \`Authorization\` header, which is how it signs in: there is no sign-in to make. Take the header off it to sign in here instead.`;

/** Why the server `name` cannot be signed in to by the browser: its provider offers no code, and it names no callback port. */
const noCallbackPort = (name: string) =>
  `\`${name}\` signs in by the browser, which needs a callback port, and it names none. Give it \`oauth: { "clientId": "…", "callbackPort": 8791 }\`, as its app is registered.`;

/**
 * The words of the sign-ins this engine holds, by server and harness folder (`signInKeyOf`), in memory: the one place a word is written.
 * `move` asks `signInMove` for what `event` does to the key's word, writes the word it answers (`none` forgets the key) and answers
 * the move; `read` is the key's state, `none` where none is held, and `find` is it or undefined. Which hold is speaking is the
 * holds' own, checked before `move`. Exported only for the tests that import it.
 */
export const signInsHeld = () => {
  const states = new Map<string, McpSignInState>();
  const find = (key: string) => states.get(key);
  const read = (key: string) => states.get(key) ?? ({ state: 'none' } satisfies McpSignInState);
  const move = (key: string, event: SignInEvent, said: Omit<McpSignInState, 'state'> = {}) => {
    const moved = signInMove(read(key).state, event);
    if (moved.kind !== 'edge') return moved;
    if (moved.to === 'none') states.delete(key);
    else states.set(key, { ...said, state: moved.to });
    return moved;
  };
  return { find, read, move };
};

/** The held sign-ins (`signInsHeld`). */
type SignInsHeld = ReturnType<typeof signInsHeld>;

/**
 * The callback ports this engine's sign-ins hold: a port is claimed by name before a sign-in's first child is spawned, and held by its
 * session once that is open, so two sign-ins asked at once never both listen there. `settle` lets a hold go once, saying how it ended.
 */
const portsHeld = (signIns: SignInsHeld) => {
  const byPort = new Map<number, Held>();
  const claimed = new Map<number, { readonly name: string; readonly key: string }>();
  const waitsOn = (port: number) => {
    const held = byPort.get(port);
    if (held) return `a sign-in to \`${held.name}\` already waits on port ${port} until ${held.until}`;
    const starting = claimed.get(port);
    return starting === undefined ? undefined : `a sign-in to \`${starting.name}\` is being started on port ${port}`;
  };
  const portOf = (key: string) =>
    [...byPort.entries()].find(([, h]) => h.key === key)?.[0] ?? [...claimed.entries()].find(([, c]) => c.key === key)?.[0];
  const settle = (port: number, held: Held, event: Settling, why?: string) => {
    if (byPort.get(port) !== held) return;
    byPort.delete(port);
    held.session.end();
    signIns.move(held.key, event, why === undefined ? {} : { why });
  };
  const cancel = (port: number) => {
    const held = byPort.get(port);
    if (held === undefined) return;
    byPort.delete(port);
    held.session.end();
  };
  return { byPort, claimed, waitsOn, portOf, settle, cancel };
};

/**
 * Why a sign-in verb is refused by an engine none of whose harnesses, `declared`, declares `mcp`: the harnesses it has.
 * @param declared The engine's harnesses, each with what it declares.
 */
export const noSignInHarness = (declared: readonly HarnessDeclared[]) =>
  `a sign-in is made inside a Claude Code session, and this engine runs no Claude Code harness. Its harnesses are: ${declared.map((h) => h.name).join(', ') || 'none'}.`;

/** The `claude mcp` CLI a sign-out runs: a test's own, else the Claude Code found at this ask, or why none was found. */
const cliFor = (seams: SignInSeams, executable: string | undefined, harnessBin: string | undefined) => {
  if (seams.cli) return seams.cli satisfies McpCli | string;
  const claude = claudeExecutableOf(executable, harnessBin);
  return (
    claude === undefined
      ? "no Claude Code was found to run `claude mcp` with: none in the engine's `harnessBin`, none bundled by the Agent SDK for this platform and none on PATH. Put one at `<harnessBin>/claude`, or set the engine's `claudeExecutable`."
      : claudeCli(claude)
  ) satisfies McpCli | string;
};

/**
 * Claude Code's sign-in of `server` cleared in `cwd` by `cli`, under the harness folder `folder`, or why not: no CLI was found, or the
 * remove failed.
 */
const clearedFromClaude = async (
  cli: McpCli | string,
  name: string,
  { recorded, given }: { readonly recorded: RemoteMcpServer; readonly given: RemoteMcpServer },
  cwd: string,
  folder: string | undefined,
  inherits: readonly string[] | undefined,
) => {
  if (typeof cli === 'string') return cli;
  mkdirSync(cwd, { recursive: true });
  return clearSignIn(cli, name, recorded, cwd, folder, given.headers, inherits);
};

/**
 * The sign-ins by a code this engine holds, by server and harness folder (`signInKeyOf`): `start` asks the provider for a code and polls
 * for the token in the
 * background (`pollDevice`), `has` says whether one waits, and `cancel` ends it, its state forgotten.
 */
const devicesHeld = (signIns: SignInsHeld, root: string, pace: number) => {
  const holds = new Map<string, DeviceHold>();
  const starting = new Set<string>();
  const start = Effect.fnUntraced(function* (name: string, key: string, server: RemoteMcpServer, route: DeviceRoute, clientId: string) {
    const code = yield* Effect.tryPromise({
      try: () => deviceCodeOf(route.deviceAuthorizationEndpoint, clientId),
      catch: (e) =>
        new McpSignInRefused({
          message: `no code was given to sign in to \`${name}\` with: ${(e as Error).message}`,
          reason: 'NotStarted',
        }),
    });
    const until = new Date(Date.now() + code.expiresInSeconds * 1000).toISOString();
    const started = { route: 'device', userCode: code.userCode, verificationUri: code.verificationUri, until } satisfies McpSignInStarted;
    const hold: DeviceHold = { abort: new AbortController(), started };
    holds.set(key, hold);
    signIns.move(key, 'start', { until, started });
    const settle = (event: Settling, why?: string) => {
      if (holds.get(key) !== hold) return;
      holds.delete(key);
      signIns.move(key, event, why === undefined ? {} : { why });
    };
    void pollDevice({ ...code, ...route, clientId, server, root, name, signal: hold.abort.signal, pace }).then(
      (ended) => (ended === 'cancelled' ? undefined : settle(ended.event, ended.why)),
      (e: unknown) => settle('failed', (e as Error).message),
    );
    return started;
  });
  const cancel = (key: string) => {
    const hold = holds.get(key);
    if (hold === undefined) return false;
    holds.delete(key);
    hold.abort.abort();
    return true;
  };
  const claim = (key: string) => {
    if (starting.has(key)) return false;
    starting.add(key);
    return true;
  };
  return { start, cancel, claim, release: (key: string) => starting.delete(key) };
};

/** The road `server` signs in by, asked of its provider; refused, in words that say to try again, where the provider cannot be reached. */
const routeAsked = (seams: SignInSeams, name: string, server: RemoteMcpServer) =>
  Effect.tryPromise({
    try: () => (seams.route ?? routeOf)(server),
    catch: (e) =>
      new McpSignInRefused({
        reason: 'NotStarted',
        message: `the provider of \`${name}\` could not be asked how to sign in: ${(e as Error).message}`,
      }),
  });

/** A browser sign-in `ask` starts for `name`, refused in words when the harness gave no address. */
const sessionAsked = (
  ask: NonNullable<SignInSeams['ask']>,
  name: string,
  server: RemoteMcpServer,
  how: Parameters<NonNullable<SignInSeams['ask']>>[2],
) =>
  Effect.tryPromise({
    try: () => ask(name, server, how),
    catch: (e) =>
      new McpSignInRefused({ message: `the harness gave no address to sign in at: ${(e as Error).message}`, reason: 'NotStarted' }),
  });

/** The failure of a sign-in verb for `message`, as `reason` says (`REFUSAL_REASONS`), a bad ask unless it says otherwise. */
const refuse = (message: string, reason: RefusalReason = 'BadArgument') => Effect.fail(new McpSignInRefused({ message, reason }));

/** The failure of a sign-in verb for something that holds what it asks (`Held`): another sign-in on its port, or on the server. */
const refuseHeld = (message: string) => refuse(message, 'Held');

/** A recorded server with each header it names a secret in given its value, refused in words where one has none. */
const valuedOf = (secrets: Secrets | undefined) =>
  Effect.fnUntraced(function* (name: string, recorded: RemoteMcpServer) {
    const { servers, unanswered } = serversNow(secrets, { [name]: recorded });
    const given = servers[name];
    if (given === undefined || !('url' in given)) return yield* refuse(unansweredWords(secrets, unanswered));
    return given;
  });

/** The browser's road of a sign-in, one at a time on a callback port: its session asked, held and watched until it ends. */
const browserOf = ({
  ports: { byPort, claimed, waitsOn, settle },
  signIns,
  seams,
  cwd,
  program,
  withinMs,
  inherits,
}: {
  ports: ReturnType<typeof portsHeld>;
  signIns: ReturnType<typeof signInsHeld>;
  seams: SignInSeams;
  cwd: string;
  program: () => string | undefined;
  withinMs: number;
  inherits: readonly string[] | undefined;
}) =>
  Effect.fnUntraced(function* (name: string, server: RemoteMcpServer, folder: string | undefined) {
    const key = signInKeyOf(name, folder);
    const port = server.oauth?.callbackPort;
    if (port === undefined) return yield* refuse(noCallbackPort(name));
    const waiting = waitsOn(port);
    if (waiting) {
      return yield* refuseHeld(
        `${waiting}, and the harness listens there for one at a time. Finish it in the browser, cancel it, or ask again after then.`,
      );
    }
    claimed.set(port, { name, key });
    return yield* Effect.gen(function* () {
      mkdirSync(cwd, { recursive: true });
      const session = yield* sessionAsked(seams.ask ?? claudeMcpSignIn, name, server, {
        cwd,
        executable: program(),
        inherits,
        redirectUri: redirectUriOf(port),
        ...(folder === undefined ? {} : { folder }),
      });
      const until = new Date(Date.now() + withinMs).toISOString();
      const started = { route: 'browser', authUrl: session.authUrl, until } satisfies McpSignInStarted;
      const held: Held = { name, key, session, until, started };
      byPort.set(port, held);
      signIns.move(key, 'start', { until, started });
      watched(held, withinMs, (event, why) => settle(port, held, event, why));
      return started;
    }).pipe(Effect.ensuring(Effect.sync(() => claimed.delete(port))));
  });

/**
 * The four verbs over the harnesses this engine has, the hold of each waiting browser sign-in kept here by its callback port
 * (`portsHeld`) and of each waiting sign-in by a code by its server's name. Each is refused, with nothing spawned, where no harness of
 * the engine declares `mcp`: only Claude Code is measured to sign in (`signsInMcp`). The Claude Code each browser sign-in runs is found
 * at each ask (`claudeExecutableOf`): `executable`, else the one in `harnessBin`, else the SDK's bundled one, else the one on PATH.
 * @param harnesses The engine's harnesses, each by its name.
 * @param root The engine's store root, under which a sign-in's folder and the held tokens are.
 * @param executable The harness program a browser sign-in runs, or undefined to look for one.
 * @param seams What a test gives in place of the real program and the provider's metadata; none by default.
 * @param harnessBin The folder the harness's program is looked for in first, or undefined for none.
 * @param secrets What the engine gives for a secret a header names, or undefined for none.
 * @param inherits The names of the engine's environment let through to the harness program, or undefined for none.
 */
export const mcpSignInVerbsOf = (
  harnesses: Record<string, HarnessConfig>,
  root: string,
  executable: string | undefined,
  seams: SignInSeams = {},
  harnessBin?: string,
  secrets?: Secrets,
  inherits?: readonly string[],
) => {
  const signIns = signInsHeld();
  const valued = valuedOf(secrets);
  const devices = devicesHeld(signIns, root, seams.pace ?? 1);
  const ports = portsHeld(signIns);
  const { byPort, waitsOn, portOf, cancel } = ports;
  const cwd = path.join(root, SIGN_IN_FOLDER);
  const withinMs = seams.withinMs ?? SIGN_IN_MS;
  const declared = declaredOf(harnesses);
  const noClaude = () => (verbHarnessOf('mcp', undefined, declared).kind === 'taken' ? undefined : noSignInHarness(declared));
  const program = () => claudeExecutableOf(executable, harnessBin);
  const browser = browserOf({ ports, signIns, seams, cwd, program, withinMs, inherits });

  const mcpSignIn = Effect.fnUntraced(function* (name: string, recorded: RemoteMcpServer, folder?: string) {
    const key = signInKeyOf(name, folder);
    const refused = signInRefused(name, recorded, noClaude);
    if (refused) return yield* refuse(refused.message, refused.reason);
    if (givesAuthorization(recorded)) return yield* refuse(authorizedByHeader(name));
    const server = yield* valued(name, recorded);
    const clientId = server.oauth?.clientId;
    if (clientId === undefined) return yield* refuse(noClient(name), 'BadArgument');
    if (signInMove(signIns.read(key).state, 'start').kind === 'refused' || !devices.claim(key)) {
      return yield* refuseHeld(`a sign-in to \`${name}\` already waits. Type its code at the provider, or cancel it and sign in again.`);
    }
    return yield* Effect.gen(function* () {
      const route = yield* routeAsked(seams, name, server);
      return route.route === 'device' ? yield* devices.start(name, key, server, route, clientId) : yield* browser(name, server, folder);
    }).pipe(Effect.ensuring(Effect.sync(() => devices.release(key))));
  });

  const mcpSignInState = (name: string, folder?: string) =>
    Effect.sync(() => signIns.read(signInKeyOf(name, folder))) satisfies Effect.Effect<McpSignInState>;

  const mcpSignOut = Effect.fnUntraced(function* (name: string, recorded: RemoteMcpServer, folder?: string) {
    const key = signInKeyOf(name, folder);
    const refused = signInRefused(name, recorded, noClaude);
    if (refused) return yield* refuse(refused.message, refused.reason);
    const ends = SIGN_OUT_ENDS[signIns.read(key).state];
    const port = portOf(key);
    if (ends === 'cancelled') {
      devices.cancel(key);
      if (port !== undefined) cancel(port);
      signIns.move(key, 'sign-out');
      return { ended: ends } satisfies McpSignedOut;
    }
    if (port !== undefined) return yield* refuseHeld(`${waitsOn(port)}: it is being started. Ask again in a moment.`);
    const given = yield* valued(name, recorded);
    signIns.move(key, 'sign-out');
    if (dropToken(root, name, given)) return { ended: ends } satisfies McpSignedOut;
    const why = yield* Effect.promise(() =>
      clearedFromClaude(cliFor(seams, executable, harnessBin), name, { recorded, given }, cwd, folder, inherits),
    );
    if (why) return yield* refuse(why);
    return { ended: ends } satisfies McpSignedOut;
  });

  return { mcpSignIn, mcpSignInState, mcpSignInCallback: callbackVerbOf(byPort, signIns), mcpSignOut };
};

/** The device road a provider advertised: the endpoint a code is asked at and the one it is polled at. */
type DeviceRoute = Extract<SignInRoute, { readonly route: 'device' }>;

/**
 * A sign-in by a code, polled until it ends: the token endpoint asked every `intervalSeconds` (5 s more after each `slow_down`), the
 * token held under `root` once the provider gives one (`holdToken`), and the sign-in ended `expired` at `expiresInSeconds`. Answers the
 * event it ended in, with why, or `cancelled` where `signal` fired; a poll the network failed is asked again at the next interval.
 * The wait is `pace` times its length, 1 outside a test. No state it answers quotes a code or a token.
 */
const pollDevice = async (
  p: DeviceCode &
    DeviceRoute & { clientId: string; server: RemoteMcpServer; root: string; name: string; signal: AbortSignal; pace: number },
) => {
  let waitMs = p.intervalSeconds * 1000 * p.pace;
  const endsAt = Date.now() + p.expiresInSeconds * 1000 * p.pace;
  while (!p.signal.aborted) {
    await new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, waitMs);
      p.signal.addEventListener('abort', () => (clearTimeout(timer), resolve()), { once: true });
    });
    if (p.signal.aborted) return 'cancelled' as const;
    if (Date.now() >= endsAt)
      return { event: 'expired', why: 'the code expired before it was typed. Sign in again for a new code.' } as const;
    const polled = await pollOnce(p.tokenEndpoint, p.clientId, p.deviceCode).catch(() => undefined);
    if (p.signal.aborted) return 'cancelled' as const;
    if (polled === undefined) continue;
    switch (polled.outcome) {
      case 'token':
        if (polled.grant === undefined) return { event: 'failed', why: 'the provider gave no token. Sign in again.' } as const;
        holdToken(p.root, p.name, p.server, polled.grant, { tokenEndpoint: p.tokenEndpoint, clientId: p.clientId });
        return { event: 'connected' } as const;
      case 'slow-down':
        waitMs += 5000 * p.pace;
        break;
      case 'expired':
        return { event: 'expired', why: 'the code expired before it was typed. Sign in again for a new code.' } as const;
      case 'denied':
        return { event: 'failed', why: 'the sign-in was refused at the provider. Sign in again, and approve the app there.' } as const;
      case 'failed':
        return { event: 'failed', why: 'the provider ended the sign-in. Sign in again.' } as const;
      case 'wait':
        break;
    }
  }
  return 'cancelled' as const;
};

/**
 * The engine's `mcpSignInCallback` over the sign-ins held by port, `byPort`, and their states: the pasted `url` judged against the
 * redirect of the sign-in waiting for `name` (`callbackRefused`), then handed to its session, whose poll settles it as it would have
 * had the browser reached the port.
 */
const callbackVerbOf = (byPort: ReadonlyMap<number, Held>, signIns: SignInsHeld) =>
  Effect.fnUntraced(function* (name: string, url: string, folder?: string) {
    const key = signInKeyOf(name, folder);
    const port = [...byPort.entries()].find(([, h]) => h.key === key)?.[0];
    const held = port === undefined ? undefined : byPort.get(port);
    const refused = callbackRefused(name, port, url);
    if (refused !== undefined || held === undefined) return yield* Effect.fail(refused ?? noneWaiting(name));
    yield* Effect.tryPromise({
      try: () => held.session.submit(url),
      catch: (e) =>
        new McpSignInRefused({
          message: `the harness did not take the address pasted for \`${name}\`: ${withoutUrl((e as Error).message, url)}. Sign in again.`,
          reason: 'BadArgument',
        }),
    });
    return signIns.find(key) ?? ({ state: 'waiting', until: held.until } satisfies McpSignInState);
  });

/** `text` with every appearance of the pasted `url` taken out: its code and state are a sign-in's, and no refusal quotes them. */
const withoutUrl = (text: string, url: string) => (url ? text.split(url).join('<the pasted address>') : text);
