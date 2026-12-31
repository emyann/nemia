/**
 * What a harness says of the MCP servers it was handed: the other half of `mcp.ts`, which is about the config handed in.
 *
 * `mcpServerStatus()` is a method on the Agent SDK's `query()` object (`sdk.d.ts:3744`), so a state can be read only from inside a
 * session. A session's first answer can be `pending`, since MCP startup is not blocking (measured 0.3.308): the hosted GitHub server,
 * handed with no token, answered `pending` at 0.4 s and `needs-auth` from 3.4 s on, in one session (`docs/harness.md`). So the read
 * asks again in the same session while any server is `pending` (`settledStatus`), once a second, for at most `MCP_SETTLE_MS`, and
 * carries the last answer: a word still `pending` then is a server that did not settle in that time. `MCP_STATE_MS` is the deadline
 * that ends the session, as its own refusal says by naming the read again as the fix.
 *
 * The read opens one short-lived Claude Code session with **every** server of a record inline (`mcpServerOf`, the one
 * producer, so the bytes judged here are the bytes a task's own session will run), asks it once, and ends it. Its input is a stream
 * nothing is ever pushed on, so no turn begins and the read costs no token — a CLI spawn of seconds, and nothing else.
 *
 * One session for a whole record, never one per server: a record of six servers is one spawn. And a read that failed is **not** an
 * absence (`observeFor`, `UNREAD`): it answers that the look failed and why, never an empty list, which a caller would read as "this
 * record holds no server" and a reader would draw as nothing at all.
 */
import { query, type McpServerStatus, type Options } from '@anthropic-ai/claude-agent-sdk';
import { mcpServerOf } from './mcp.ts';
import { withTokenHelpers } from './mcp-token.ts';
import type { RemoteMcpServer } from './seam.ts';
import { claudeFolderEnv, claudeFolderOf, claudeInherited, forgetHeldNeedsAuth } from './claude/folder.ts';
import { claudeConfigFile, claudeTrust } from './claude/trust.ts';
import path from 'node:path';

/**
 * The five words a harness has for a server's state, as the SDK reports them (`sdk.d.ts:1537-1596`), carried and never re-worded.
 * Re-read on SDK 0.3.316, 0.3.322, 0.3.323, 0.3.325, 0.3.333, 0.3.336, 0.3.337, 0.3.353, 0.3.354 and 0.3.358 and unchanged;
 * `McpServerStatus` carries `config`, `scope` and `source` beside them, which nobody here reads (`docs/harness.md`,
 * *The MCP sign-in affordances*).
 */
export const MCP_STATES = ['connected', 'needs-auth', 'failed', 'pending', 'disabled'] as const;

/** One server's state, as the harness says it: its words, how many tools it offers while connected, and its error while failed. */
export type McpServerState = {
  readonly name: string;
  readonly status: (typeof MCP_STATES)[number];
  readonly tools?: number;
  readonly error?: string;
};

/**
 * What a read of a record's states answers: the state of each server the harness reported, or that the look failed and why. Never an
 * empty list for a record that holds servers — an absence read off a failed look is not an absence.
 */
export type McpServersRead =
  | { readonly read: true; readonly servers: readonly McpServerState[] }
  | { readonly read: false; readonly why: string };

/**
 * How long a whole read may take before the look is called failed and the session ended: six servers at the SDK's 5 s connect each.
 * Exported only for the tests that import it.
 */
export const MCP_STATE_MS = 45_000;

/** How long a read keeps asking a session whose servers still say `pending`, inside `MCP_STATE_MS`. */
export const MCP_SETTLE_MS = 30_000;

/** How long a read waits between two asks of one session while a server still says `pending`. */
const SETTLE_PACE_MS = 1_000;

/**
 * What `status` answers once no server it names is `pending`, asked again every `paceMs` until then, for at most `withinMs`, or until
 * `stop` fires: the last answer, whatever it said, so a server that never settles is carried `pending` rather than failing the look.
 * Exported only for the tests that import it.
 * @param status One ask of an open session for its servers' states.
 * @param stop The caller's bound: once it fires, no ask follows, and the last answer is carried.
 * @param withinMs How long to keep asking while a server says `pending`.
 * @param paceMs How long to wait between two asks.
 */
export const settledStatus = async (
  status: () => Promise<readonly McpServerStatus[]>,
  stop: AbortSignal,
  withinMs: number = MCP_SETTLE_MS,
  paceMs: number = SETTLE_PACE_MS,
) => {
  const until = Date.now() + withinMs;
  let said = await status();
  while (said.some((s) => s.status === 'pending') && !stop.aborted && Date.now() + paceMs <= until) {
    await new Promise<void>((resolve) => {
      const done = () => {
        clearTimeout(timer);
        stop.removeEventListener('abort', done);
        resolve();
      };
      const timer = setTimeout(done, paceMs);
      stop.addEventListener('abort', done, { once: true });
    });
    if (stop.aborted) break;
    said = await status();
  }
  return said;
};

/**
 * The one ask of a harness this file makes, as a seam: a session opened with `servers` inline, its MCP states, its end. A test gives
 * its own and counts the sessions opened; `claudeMcpStatus` is the real one.
 *
 * `stop` is how the caller's bound ends it: an ask that is still waiting when the read's time is up is aborted on that signal, and
 * ends its session there and then. An ask that ignores it leaves a session behind, which is what the bound exists to prevent.
 */
export type McpStatusAsk = (
  servers: Record<string, RemoteMcpServer>,
  cwd: string,
  executable: string | undefined,
  stop: AbortSignal,
  folder?: string,
  inherits?: readonly string[],
) => Promise<readonly McpServerStatus[]>;

/** `cwd` trusted in the harness folder's own file, a help and no need: where the file cannot be written the session is asked as it is. */
const trustedUnder = (cwd: string, folder: string) => {
  try {
    return claudeTrust(path.resolve(cwd), claudeConfigFile(folder)).refused === null;
  } catch {
    return false;
  }
};

/**
 * The real ask: one `query()` in this process, the servers on `Options.mcpServers` and nothing else loaded
 * (`Options.strictMcpConfig`), no setting source, so neither the owner's own servers nor the checkout's `.mcp.json` join the answer
 * and what comes back is the record's servers alone. The session runs with the owner's default Claude Code configuration — which is
 * what makes a sign-in made here the sign-in a task's own session finds — and its
 * environment is what a session's is laid over (`claudeInherited`), so a server it starts is given what a task's own is.
 *
 * Its prompt is a stream that yields nothing and is closed only after the states are read: a turn begins when a word is pushed, and
 * none ever is. The states are asked until they settle (`settledStatus`), all in this one session.
 *
 * Under a harness folder (`folder`, `claudeFolderEnv`) the session runs in the folder's own config, and the folder's `.claude.json`
 * trusts the session's `cwd` first, which Claude Code asks of a folder before it runs a `headersHelper` there (`docs/harness.md`).
 *
 * `end` is the session's end — the held prompt released and the SDK's own controller aborted, so the child goes — and it is safe to
 * call twice: it runs on the caller's `stop` and again when the ask returns, whichever comes first.
 * @param servers The servers the session is opened with, by name, spelled as a task's session is handed them.
 * @param cwd The folder the session runs in.
 * @param executable The Claude Code to run, undefined for the Agent SDK's own.
 * @param stop Ends the ask and its session once it fires.
 * @param folder The config folder the session runs under, undefined for the engine's own.
 * @param inherits The names of the engine's environment let through to the session, undefined for none.
 */
export const claudeMcpStatus: McpStatusAsk = async (servers, cwd, executable, stop, folder, inherits) => {
  const abort = new AbortController();
  let close = () => {};
  const held: AsyncIterable<never> = {
    [Symbol.asyncIterator]: () => ({
      next: async () => {
        await new Promise<void>((resolve) => {
          close = resolve;
        });
        return { done: true as const, value: undefined as never };
      },
    }),
  };
  const options: Options = {
    cwd,
    abortController: abort,
    settingSources: [],
    strictMcpConfig: true,
    mcpServers: servers,
    env: { ...claudeInherited(inherits), ...claudeFolderEnv(folder) },
    ...(executable === undefined ? {} : { pathToClaudeCodeExecutable: executable }),
  };
  const end = () => {
    close();
    abort.abort();
  };
  stop.addEventListener('abort', end, { once: true });
  if (folder !== undefined) trustedUnder(cwd, folder);
  const q = query({ prompt: held, options });
  try {
    return await settledStatus(() => q.mcpServerStatus(), stop);
  } finally {
    stop.removeEventListener('abort', end);
    end();
  }
};

/**
 * Whether the harness `harness` files a sign-in for a remote MCP server — so a server of its task that reports `needs-auth` is a
 * session that will reach no tool of it — read off the harness's name, as its trust of a folder is (`folderTrust`). `undefined` is
 * the default harness, which is one.
 *
 * True for the one that runs Claude Code (`claude`), which files a sign-in under `name|sha256({type,url,headers})[:16]` in its own store
 * and finds it again from any session handed the same bytes. False for every other: nothing of Codex's sign-in has been measured — not
 * whether it has one, not where it would file it — and a remote A2A agent loads the servers its own operator configured. A caller that
 * stops a task on `needs-auth` stops it for the harnesses this answers true for and no other.
 * @param harness The harness's name, or undefined for the default harness.
 */
export const signsInMcp = (harness: string | undefined) => harness === undefined || harness === 'claude';

/** `tools` and `error` as a state carries them: each left out where the harness said none, never filled with a 0 that reads as a fact. */
const saidOf = (s: McpServerStatus) => ({
  ...(s.tools === undefined ? {} : { tools: s.tools.length }),
  ...(s.error === undefined || s.error === '' ? {} : { error: s.error }),
});

/**
 * The state of each server of `servers`, read in one session (`how.ask`, the real one by default, which asks until no server is
 * `pending`, and `how.withinMs` its bound): every server of the record named once, in the record's own order, with what the harness
 * said of it — and a server the harness named not at all left `pending`, since it was handed and has reported nothing.
 *
 * A look that failed answers `{ read: false, why }`, naming what to type: a task whose server's state could not be read is filed, not
 * refused.
 * A state word the harness does not have — an SDK that grew a sixth — is carried as a failed look rather than re-worded, so no caller
 * reads an unknown word as `connected`.
 *
 * The bound ends the ask as well as the wait: losing a `Promise.race` does not stop what lost it, so the ask is handed an
 * `AbortSignal` the bound fires. Without it the session a hanging server made slow would be left running — one more child per tick
 * pass and per page read — which is the thing the bound exists to prevent.
 * @param servers The remote servers to read, by name, in the record's order.
 * @param cwd The folder the reading session runs in.
 * A server with a token held (`how.tokenFiles`, by name) is handed the helper that reads it, laid after `mcpServerOf` as a task's session
 * is handed it (`withTokenHelpers`), so a server signed in by a code reads `connected` where a session would.
 * @param how How it is read: `ask`, the read itself (the real one where unset), `executable`, the program it runs, `tokenFiles`, the token
 *   file of each server that has one, `harnessFolder`, the harness folder the session runs under (`claudeFolderEnv`), `inherits`, the
 *   names of the engine's environment let through to it, and `withinMs`, its bound in milliseconds (`MCP_STATE_MS` where unset). A
 *   server whose token is held has its entry taken out of that folder's needs-auth cache first (`forgetHeldNeedsAuth`): the entry was
 *   written by a read before the sign-in, and would keep it `needs-auth`.
 */
export const mcpServersRead = async (
  servers: Record<string, RemoteMcpServer>,
  cwd: string,
  how: {
    ask?: McpStatusAsk;
    executable?: string;
    withinMs?: number;
    tokenFiles?: Readonly<Record<string, string>> | undefined;
    harnessFolder?: string;
    inherits?: readonly string[] | undefined;
  } = {},
) => {
  const { ask = claudeMcpStatus, executable, withinMs = MCP_STATE_MS, tokenFiles, harnessFolder, inherits } = how;
  const handed = withTokenHelpers(Object.fromEntries(Object.entries(servers).map(([name, s]) => [name, mcpServerOf(s)])), tokenFiles);
  forgetHeldNeedsAuth(claudeFolderOf(harnessFolder), Object.keys(tokenFiles ?? {}));
  const stop = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let said: readonly McpServerStatus[];
  try {
    said = await Promise.race([
      ask(handed, cwd, executable, stop.signal, harnessFolder, inherits),
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () =>
            reject(
              new Error(
                `the session read no state within ${withinMs / 1000}s (the harness takes up to 5s to connect each server). Read it again; a server that is unreachable makes every read slow.`,
              ),
            ),
          withinMs,
        );
        timer.unref();
      }),
    ]);
  } catch (e) {
    stop.abort();
    return {
      read: false,
      why: `the state of ${Object.keys(servers).length} server(s) could not be read: ${(e as Error).message}`,
    } satisfies McpServersRead;
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
  const by = new Map(said.map((s) => [s.name, s]));
  const odd = said.find((s) => !(MCP_STATES as readonly string[]).includes(s.status));
  if (odd) {
    return {
      read: false,
      why: `the harness said \`${odd.name}\` is "${odd.status}", which is no state this runtime knows (${MCP_STATES.join(', ')}): a newer harness grew one. Read \`sdk.d.ts\` and add it to MCP_STATES in src/harness/mcp-state.ts.`,
    } satisfies McpServersRead;
  }
  return {
    read: true,
    servers: Object.keys(servers).map((name) => {
      const s = by.get(name);
      return s ? { name, status: s.status, ...saidOf(s) } : { name, status: 'pending' as const };
    }),
  } satisfies McpServersRead;
};
