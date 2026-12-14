/** The stand-in's sign-in verbs (`testEngine`), in a file of their own: `test-engine.ts` is at its length. */
import { Effect } from 'effect';
import type { RefusalReason } from '../core/refusal-reasons.ts';
import type { RemoteMcpServer } from '../harness/seam.ts';
import type { EngineShape } from './engine.ts';
import { callbackRefused, McpSignInRefused, signInKeyOf, type McpSignInStarted, type McpSignInState } from './mcp-sign-in.ts';
import { mcpStateRefusal } from './options.ts';
import { SIGN_OUT_ENDS, signInMove, signInWaits } from './sign-in-machine.ts';
import { claudeLoginCodeOf } from '../harness/claude/login.ts';
import { codeRefusal, noAccountSignIn, noneWaiting, startHeld, type HarnessSignInState } from './harness-sign-in.ts';

/**
 * The four sign-in verbs over a stand-in's memory, and the road each takes: by the browser where the server names a callback port,
 * by a code where it does not. Refused where the server has no OAuth client, or (`held`) where a sign-in to it still waits, or another
 * waits on its port, as the real verbs are. A sign-in answers a code or an address built from the client id and waits, its state
 * carrying what it answered (`started`), until a test settles it (`settleSignIn`) or a sign-out cancels it. A pasted callback is judged
 * as the real verb judges it (`callbackRefused`), and one handed on is recorded (`callbacks`) and leaves the sign-in waiting until a
 * test settles it, as the real one waits for its poll. It spawns nothing and stores nothing, so it refuses no engine for having no
 * Claude Code harness: that difference is declared on `APART`.
 */
export const signInHeld = () => {
  const states = new Map<string, McpSignInState>();
  const byPort = new Map<number, string>();
  const signIns: Array<{ readonly name: string; readonly route: McpSignInStarted['route']; readonly folder?: string }> = [];
  const signOuts: string[] = [];
  const callbacks: Array<{ readonly name: string; readonly url: string }> = [];
  const refuse = (message: string, reason: RefusalReason = 'BadArgument') => Effect.fail(new McpSignInRefused({ message, reason }));
  const noClient = (name: string, server: RemoteMcpServer) => {
    const refused = mcpStateRefusal({ [name]: server });
    if (refused) return refused;
    return server.oauth === undefined ? `\`${name}\` names no OAuth client, and a sign-in is made through one.` : undefined;
  };
  const read = (key: string) => states.get(key) ?? { state: 'none' as const };
  const refusedStart = (key: string) => signInMove(read(key).state, 'start').kind === 'refused';
  const verbs: Pick<EngineShape, 'mcpSignIn' | 'mcpSignInState' | 'mcpSignInCallback' | 'mcpSignOut'> = {
    mcpSignIn: (name, server, folder) => {
      const key = signInKeyOf(name, folder);
      const refused = noClient(name, server);
      const oauth = server.oauth;
      if (refused || oauth === undefined) return refuse(refused ?? `\`${name}\` names no OAuth client.`);
      if (refusedStart(key)) return refuse(`a sign-in to \`${name}\` already waits.`, 'Held');
      const port = oauth.callbackPort;
      const other = port === undefined ? undefined : byPort.get(port);
      if (port !== undefined && other !== undefined)
        return refuse(`a sign-in to \`${other.slice(other.indexOf('|') + 1)}\` already waits on port ${port}.`, 'Held');
      const until = new Date(Date.UTC(2026, 9, 22, 12, 5)).toISOString();
      const started: McpSignInStarted =
        port === undefined
          ? { route: 'device', userCode: 'WDJB-MJHT', verificationUri: 'https://github.com/login/device', until }
          : { route: 'browser', authUrl: `https://github.com/login/oauth/authorize?client_id=${oauth.clientId}&state=stand-in`, until };
      signIns.push({ name, route: started.route, ...(folder === undefined ? {} : { folder }) });
      if (port !== undefined) byPort.set(port, key);
      states.set(key, { state: 'waiting', until, started });
      return Effect.succeed(started);
    },
    mcpSignInState: (name, folder) => Effect.sync(() => states.get(signInKeyOf(name, folder)) ?? { state: 'none' as const }),
    mcpSignInCallback: (name, url, folder) => {
      const key = signInKeyOf(name, folder);
      const port = [...byPort.entries()].find(([, held]) => held === key)?.[0];
      const refused = callbackRefused(name, port, url);
      if (refused !== undefined) return Effect.fail(refused);
      callbacks.push({ name, url });
      return Effect.sync(() => states.get(key) ?? { state: 'none' as const });
    },
    mcpSignOut: (name, server, folder) => {
      const key = signInKeyOf(name, folder);
      const refused = noClient(name, server);
      if (refused) return refuse(refused);
      signOuts.push(name);
      const ends = SIGN_OUT_ENDS[read(key).state];
      for (const [port, held] of byPort) if (held === key) byPort.delete(port);
      states.delete(key);
      return Effect.succeed({ ended: ends });
    },
  };
  const settleSignIn = (name: string, state: McpSignInState, folder?: string) => {
    const key = signInKeyOf(name, folder);
    for (const [port, held] of byPort) if (held === key) byPort.delete(port);
    states.set(key, state);
  };
  return { verbs, read: { signIns, signOuts, callbacks, settleSignIn } };
};

/**
 * The four account sign-in verbs over a stand-in's memory, for the harnesses `names`: a start answers waiting with an address and a bound,
 * a code is judged as the real verb judges it (`claudeLoginCodeOf`), counted and never kept, and settles the sign-in `connected` with a
 * fixed account, a cancel answers none. A harness not among `names` is refused as one with no account sign-in. It spawns nothing.
 * @param names The harnesses the stand-in has.
 */
export const accountSignInHeld = (names: readonly string[]) => {
  const states = new Map<string, HarnessSignInState>();
  const started: string[] = [];
  const codes = { count: 0 };
  const read = (name: string) => states.get(name) ?? ({ state: 'none' } satisfies HarnessSignInState);
  const refusedFor = (name: string) => (names.includes(name) ? undefined : noAccountSignIn(name, names));
  const verbs: Pick<EngineShape, 'harnessSignIn' | 'harnessSignInState' | 'harnessSignInCode' | 'harnessSignInCancel'> = {
    harnessSignIn: (name) => {
      const refused = refusedFor(name);
      if (refused) return Effect.fail(refused);
      if (signInMove(read(name).state, 'start').kind === 'refused') return Effect.fail(startHeld(name));
      const state = {
        state: 'waiting',
        url: 'https://claude.ai/oauth/authorize?state=stand-in',
        until: new Date(Date.UTC(2026, 9, 22, 12, 5)).toISOString(),
      } satisfies HarnessSignInState;
      started.push(name);
      states.set(name, state);
      return Effect.succeed(state);
    },
    harnessSignInState: (name) => {
      const refused = refusedFor(name);
      return refused ? Effect.fail(refused) : Effect.sync(() => read(name));
    },
    harnessSignInCode: (name, pasted) => {
      const refused = refusedFor(name);
      if (refused) return Effect.fail(refused);
      if (!signInWaits(read(name).state)) return Effect.fail(noneWaiting(name));
      const code = claudeLoginCodeOf(pasted.trim());
      if (code.kind === 'refused') return Effect.fail(codeRefusal(name, code.reason));
      codes.count += 1;
      const state = { state: 'connected', account: { email: 'person@example.com', plan: 'max' } } satisfies HarnessSignInState;
      states.set(name, state);
      return Effect.succeed(state);
    },
    harnessSignInCancel: (name) => {
      const refused = refusedFor(name);
      if (refused) return Effect.fail(refused);
      states.delete(name);
      return Effect.succeed({ state: 'none' } satisfies HarnessSignInState);
    },
  };
  return { verbs, read: { accountSignIns: started, accountCodes: codes } };
};
