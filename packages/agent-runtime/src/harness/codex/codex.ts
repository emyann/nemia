/**
 * Codex, through `codex exec`: the sandboxes and efforts it takes, the trust it is extended, and its spec.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { setsFolderVariable } from '../args.ts';
import type { McpServer, SpawnRequest } from '../seam.ts';
import type { HarnessIO, HarnessSpec } from '../detached/detached.ts';
import { AUTH_FILE, codexHome, FILE_SIGN_IN } from './folder.ts';
import { codexSignInCopy } from './handed.ts';
import { codexHomeReady, codexRecordsTaken } from './home.ts';
import { codexProgramReads } from './program.ts';
import { CODEX_START, codexOutput, codexPartials } from './stream.ts';
import {
  CODEX_DECLARATION,
  CODEX_DEFAULT_SANDBOX,
  CODEX_EFFORTS,
  CODEX_FILE_SIGN_IN_COMMAND,
  CODEX_INHERITS,
  CODEX_SANDBOXES,
  CODEX_SIGN_IN_COMMAND,
} from './vocabulary.ts';
import { resumeGoneWords } from '../records.ts';
import { codexCompressedRollout, codexKeptRollout, codexRecords, codexRolloutEvents, codexRolloutFile } from './transcript.ts';
import { codexMcpServerNames, codexMcpServers } from '../mcp.ts';
import { programIn } from '../harness-bin.ts';
import { harnessMounts } from '../pass.ts';
import { quote, WORDS_QUOTE } from '../../core/quote.ts';

/**
 * The project paths a Codex config trusts.
 *
 * Reads only `[projects."<path>"]` tables holding `trust_level = "trusted"` — the shape Codex writes
 * itself — not TOML in general. A config it cannot read trusts nothing.
 * Exported only for the tests that import it.
 * @param toml The text of the harness's config file.
 */
export const trustedProjects = (toml: string) => {
  const trusted = new Set<string>();
  let current: string | undefined;
  for (const raw of toml.split('\n')) {
    const line = raw.trim();
    const table = /^\[projects\."((?:[^"\\]|\\.)*)"\]$/.exec(line);
    if (table) {
      current = table[1];
      continue;
    }
    if (line.startsWith('[')) {
      current = undefined;
      continue;
    }
    if (current !== undefined && /^trust_level\s*=\s*"trusted"$/.test(line)) trusted.add(current);
  }
  return trusted;
};

/** The tools that change files. Codex has no tool list — one shell, three sandboxes — so these decide. */
const WRITES: readonly string[] = ['Bash', 'Write', 'Edit'];

/**
 * The sandbox a task runs in: the one it named, `workspace-write` when it named none — and
 * `read-only` whenever its `tools` has none of Bash, Write or Edit, whatever it named, because the
 * narrower of two fences is the one that was asked for. A list that has one of them does not
 * narrow Codex at all: Codex cannot take its shell away and leave its edits.
 *
 * A word that is not a sandbox never arrives through `file()`, which refuses it; a direct caller
 * gets the default.
 */
const sandboxOf = (r: Pick<SpawnRequest, 'config'>) => {
  if (r.config?.tools && !r.config?.tools.some((t) => WRITES.includes(t))) return 'read-only';
  const asked = r.config?.permissionMode === 'bypassPermissions' ? 'danger-full-access' : r.config?.permissionMode;
  return asked !== undefined && CODEX_SANDBOXES.includes(asked) ? asked : CODEX_DEFAULT_SANDBOX;
};

/**
 * Why Codex cannot hold a task's mounts — or `undefined`. Codex reads the whole disk in its `read-only` and `workspace-write`
 * sandboxes, so a read-only mount is held as it is and given no flag. It refuses a writable mount, which only `--add-dir` would
 * give and `exec resume` rejects after the id, and a read-only one in `danger-full-access`, which writes everywhere.
 * A mount that is the backend's alone is no ask of Codex's.
 */
const codexMountRefusal = (task: Omit<SpawnRequest, 'name'>) => {
  const mounts = harnessMounts(task.config?.mounts);
  const writable = mounts.find((m) => !m.readOnly);
  if (writable) {
    return `\`mounts\` gives the session ${writable.path} writable, and Codex can write only its workspace: \`--add-dir\`, which would widen it, is rejected when a session is resumed. Mount the folder read-only, or file the task on Claude Code.`;
  }
  const held = mounts.find((m) => m.readOnly);
  if (held && sandboxOf(task) === 'danger-full-access') {
    return `\`mounts\` gives the session ${held.path} read-only, and Codex's \`danger-full-access\` sandbox writes everywhere. Name the \`workspace-write\` or \`read-only\` sandbox as \`permissionMode\`, or leave the mount off.`;
  }
  return undefined;
};

/** A session's servers as Codex's one `mcp_servers` override, or no argument when it has none. */
const codexMcpArgs = (mcp: Record<string, McpServer>) => (Object.keys(mcp).length ? ['-c', `mcp_servers=${codexMcpServers(mcp)}`] : []);

/** Why Codex cannot connect to one of these servers, or `undefined`: an SSE server, which it has no transport for. */
const sseRefusal = (mcp: Record<string, McpServer> | undefined) => {
  const sse = Object.entries(mcp ?? {}).find(([, s]) => 'url' in s && s.type === 'sse');
  return sse
    ? `\`mcp.${sse[0]}\` is an SSE server, and Codex connects only to stdio and streamable HTTP servers. Give \`type: "http"\` if the server speaks it, or leave the server off a Codex task.`
    : undefined;
};

/** How long `codex login status` is given to answer before a spawn goes on without its answer (`signedOutRefusal`). */
export const CODEX_SIGN_IN_MS = 15_000;

/**
 * Whether Codex is signed in on this machine, as `codex login status` answers within `ms` under the environment `env` from the folder
 * `cwd`: exit 0 is `signed-in`; any other exit `signed-out`, with the last line Codex printed (`said`); an answer that never comes, and a
 * `codex` that does not start, `unknown` — an unknown answer is not a signed-out one. The runtime's read of a harness's sign-in, which
 * the spawn's refusal (`signedOutRefusal`) and a layer above it share.
 */
export type CodexSignIn =
  | { readonly state: 'signed-in' }
  | { readonly state: 'signed-out'; readonly said: string | undefined; readonly code: number }
  | { readonly state: 'unknown' };

/**
 * The Codex a session runs and its sign-in asks: `<harnessBin>/codex` where it exists, read at every call (`programIn`), else the
 * `codex` on PATH.
 * @param harnessBin The folder the engine keeps harness programs in, or undefined for the program on PATH.
 */
export const codexProgramOf = (harnessBin?: string) => programIn(harnessBin, 'codex') ?? 'codex';

/**
 * Asks `<program> login status` (`CodexSignIn`): the `codex` on PATH unless a caller names the one it runs (`codexProgramOf`).
 * @param env The environment the command runs with.
 * @param ms How long the command may run, in milliseconds, before it is read as unknown.
 * @param cwd The folder the command runs in, or undefined for the runtime's own.
 * @param program The program to run, the one on PATH unless a caller names another.
 * @param settings Overrides of its settings, on its command line; none unless a caller gives some.
 */
export const codexSignIn = (
  env: NodeJS.ProcessEnv,
  ms: number,
  cwd?: string,
  program: string = 'codex',
  settings: readonly string[] = [],
) => {
  const ran = spawnSync(program, ['login', ...settings, 'status'], {
    ...(cwd === undefined ? {} : { cwd }),
    encoding: 'utf8',
    timeout: ms,
    env,
  });
  if (ran.error !== undefined || ran.status === null) return { state: 'unknown' } satisfies CodexSignIn;
  if (ran.status === 0) return { state: 'signed-in' } satisfies CodexSignIn;
  const said = `${ran.stdout ?? ''}\n${ran.stderr ?? ''}`
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .at(-1);
  return { state: 'signed-out', said, code: ran.status } satisfies CodexSignIn;
};

export { CODEX_SIGN_IN_COMMAND } from './vocabulary.ts';

/**
 * Why Codex cannot start the session `r` because it is signed out on this machine, or `undefined`. It asks `codex login status`
 * (`codexSignIn`), in the session's working root and environment — what it inherits (`inherited`), under the task's own `config.env`
 * — as the user the engine runs as, which is the user Codex would run as. Signed out, the words quote the last line Codex printed and
 * name the command that signs in. Unknown refuses nothing: a missing binary fails the spawn in its own words, as it did before.
 *
 * A session with a home of its own is asked under that home, by the file its sign-in is copied to. Signed out there, the machine may still
 * be signed in through the system's keychain, which no walled session reads, so the words name the one command that signs in to the file.
 */
const signedOutRefusal = (r: SpawnRequest, inherited: NodeJS.ProcessEnv, ms: number, program: string) => {
  const env = { ...inherited, ...r.config?.env, ...r.secretEnv, ...homeEnv(r) };
  const read = codexSignIn(env, ms, r.cwd, program, r.sessionFolder === undefined ? [] : FILE_SIGN_IN);
  if (read.state !== 'signed-out') return undefined;
  const answer = read.said === undefined ? `exited ${read.code}` : `said "${quote(read.said, WORDS_QUOTE)}"`;
  if (r.sessionFolder !== undefined)
    return `A walled Codex session is not signed in: \`codex login status\` ${answer}. It reads the sign-in from ${path.join(codexHome(), AUTH_FILE)} alone, never from the system's keychain. Sign in to that file with \`${CODEX_FILE_SIGN_IN_COMMAND}\`, as the user the engine runs as, then try again.`;
  return `Codex is not signed in on this machine: \`codex login status\` ${answer}. Sign in with \`${CODEX_SIGN_IN_COMMAND}\`, as the user the engine runs as, then try again.`;
};

/** The home a session with one of its own runs under, as its environment; nothing for one that runs under the host's or its task's. */
const homeEnv = ({ sessionFolder }: SpawnRequest) => Object.fromEntries(sessionFolder === undefined ? [] : [['CODEX_HOME', sessionFolder]]);

/** The argv of `codex exec` for `r`, in the order `codexHarness` gives it. */
const codexExecArgs = (r: SpawnRequest, io?: HarnessIO) => [
  'exec',
  '--json',
  '--skip-git-repo-check',
  '-C',
  r.cwd,
  '-s',
  sandboxOf(r),
  ...(r.config?.model ? ['-m', r.config?.model] : []),
  ...(r.config?.worktree ? ['--worktree'] : []),
  ...(io?.closeoutFile && io.closeoutSchemaFile ? ['--output-schema', io.closeoutSchemaFile, '-o', io.closeoutFile] : []),
  ...(r.config?.effort ? ['-c', `model_reasoning_effort="${r.config?.effort}"`] : []),
  ...(r.sessionFolder === undefined ? [] : FILE_SIGN_IN),
  ...codexMcpArgs(r.config?.mcp ?? {}),
  ...(io?.trustedDirs ?? []).flatMap((dir) => ['-c', `projects."${dir}".trust_level="trusted"`]),
  ...(r.resumeFrom ? ['resume', r.resumeFrom] : []),
  r.brief,
];

/**
 * A session's own home is made ready first (`codexHomeReady`). Signed out, the spawn is refused before anything else is read
 * (`signedOutRefusal`).
 *
 * Trust is extended, never granted.
 *
 * Codex keeps `.git` read-only inside its sandbox on purpose, so a step can only commit its own
 * work when a rule lets `git add`/`git commit` run outside it — and Codex loads a project's rules
 * only when the project is trusted: in a worktree, when the repository and the worktree both are. A
 * worktree is a new path, so it is never trusted on its own.
 *
 * So a worktree whose repository you already trust in your own Codex config is trusted for the
 * run, and nothing else is. Trusting a repository you never trusted would also load whatever other
 * Codex settings it ships, and that is not a decision this engine gets to make for you.
 *
 * The directory trust is extended from is the task's `config.codex.trustFrom`, and it decides
 * alone: trusted, it and the `cwd` are; not, nothing is. A task that names none is extended no trust.
 *
 * The same config is read for the MCP servers it names. Codex merges a task's `mcp_servers` into
 * the operator's, so a task server with one of their names becomes a mix of the two — the task's
 * command with the operator's args and env — or fails to load when the
 * transports differ. Such a task is refused here, at spawn, where the config is read as it is now.
 */
const codexPrepare = (r: SpawnRequest, inherited: NodeJS.ProcessEnv, signInMs: number, program: string) => {
  codexHomeReady(r);
  const signedOut = signedOutRefusal(r, inherited, signInMs, program);
  if (signedOut) throw new Error(signedOut);
  const home = r.config?.harnessFolder ?? codexHome();
  if (r.resumeFrom !== undefined && !setsFolderVariable(r.config, 'CODEX_HOME') && codexKeptRollout(r.resumeFrom, home) === undefined)
    throw new Error(resumeGoneWords('Codex', r.resumeFrom, home));
  const config = path.join(codexHome(), 'config.toml');
  let toml: string;
  try {
    toml = fs.readFileSync(config, 'utf8');
  } catch {
    return {};
  }
  const operators = codexMcpServerNames(toml);
  const taken = Object.keys(r.config?.mcp ?? {}).filter((name) => operators.has(name));
  if (taken.length) {
    throw new Error(
      `${taken.map((n) => `\`mcp.${n}\``).join(', ')}: ${config} already has a server by that name, and Codex merges a task's server into the operator's — keeping the operator's args and env beside the task's — rather than replacing it. Give the task's server another name.`,
    );
  }
  const named = r.config?.codex?.trustFrom;
  if (named === undefined) return {};
  const from = path.resolve(named);
  return trustedProjects(toml).has(from) ? { trustedDirs: [...new Set([from, r.cwd])] } : {};
};

/**
 * Codex, through `codex exec`. Its argv, in order:
 *
 * 1. `exec --json --skip-git-repo-check -C <cwd>`: JSONL events on stdout, run outside a git repository too, in the
 *    task's working root.
 * 2. `-s <sandbox>`: the sandbox the task named, as itself (`sandboxOf`), so a task that asks for a reviewer that cannot
 *    write gets one. Its output never says the sandbox, so the command says it beside its argv (`ranIn`), the attempt's mode.
 * 3. `-m <model>`, where the task names one.
 * 4. `--worktree`, where the task asks for one. Codex's worktree flag takes no value, so it is safe immediately before
 *    the prompt, unlike Claude's; the spec is where that difference lives, so the engine never learns that harnesses
 *    disagree about anything.
 * 5. `--output-schema <file> -o <file>`, when the task asked for a closing statement: the final message conforms to the
 *    schema, which Codex holds strict, and is written where the runner chose, outside the workspace, so it cannot travel
 *    into the next step's branch.
 * 6. `-c model_reasoning_effort="<effort>"`: effort is a config override, as `codex exec` has no flag for it.
 *    A session with a home of its own is then given `-c cli_auth_credentials_store="file"` (`FILE_SIGN_IN`), and that home as `CODEX_HOME`.
 * 7. `-c mcp_servers=<table>`: the task's MCP servers, as one override of the whole table. Codex merges it into the
 *    operator's own `mcp_servers`, never puts it in their place — `-c mcp_servers={}` leaves every one of them loaded —
 *    so, unlike Claude Code, a Codex task still has the operator's servers.
 * 8. `-c projects."<dir>".trust_level="trusted"` for each directory `prepare` found trusted: what lets a repository's
 *    own `.codex/rules` load in a worktree. The directory is the task's `config.codex.trustFrom`, and the `cwd` beside
 *    it.
 * 9. `resume <id>`, last after every flag: its own usage is `[SESSION_ID] [PROMPT]`, and it rejects `-C`, `-s` and
 *    `--add-dir` after the id ("unexpected argument").
 * 10. The brief.
 *
 * A read-only mount (`config.mounts`) is given nothing: the sandbox reads the whole disk and writes only the workspace.
 *
 * It refuses what Codex would drop without a word: a deny or an allow list, as Codex has no tool list, only a sandbox; a
 * spend cap, as `codex exec` has none and its stream counts tokens, not dollars — its config's budgets are token
 * budgets; Claude Code's flags, as `codex exec` is another CLI. It reads what a session consumed from the same JSONL
 * (`codexOutput`: tokens from `turn.completed`, tool calls by item), each event it reads decoded by `CodexEventSchema` — a
 * line that does not decode leaves that session unread while it runs, and failed once it has ended — and the conversation from Codex's
 * own rollout of the thread rather than the stream: the rollout dates every record, and `exec --json` dates none. Its `start` is
 * the stream's `thread.started`, whose `thread_id` the worker reads as the session's id, which a resume and the rollout are found by.
 * Its worker keeps stdout apart (`streams`), so a session is followed live (`follow`): its state, then its rollout's events as Codex
 * writes them, each message whole (`codexPartials`), its stdout decoded as it comes.
 *
 * Behind a wall each session runs under a home of its own (`home`, `ownHomeOps`): its settings and sign-in copied from the host's, its
 * conversation taken back once it has ended. Where its program lies in the host's home, that program's release is given to read (`reads`).
 * A task whose `env` names a `CODEX_HOME` runs under that one.
 *
 * Its `prepare` refuses a spawn while Codex is signed out (`signedOutRefusal`), asking for no longer than `signInMs`,
 * `CODEX_SIGN_IN_MS` unless a test shortens it. Its program, spawned and asked, is `<harnessBin>/codex` where it exists at that spawn,
 * else the `codex` on PATH (`codexProgramOf`), found by its `prepare` and run by its `command` as `io.program`; the engine gives its
 * `harnessBin` through `inHarnessBin`.
 * @param o The harness's options: `signInMs`, how long its sign-in is asked for, in milliseconds (`CODEX_SIGN_IN_MS` where unset),
 *   and `harnessBin`, the folder its program is looked for in first (PATH alone where unset).
 */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- it returns its own call, whose type inference cannot give
export const codexHarness = (o: { signInMs?: number; harnessBin?: string } = {}): HarnessSpec => ({
  name: 'codex',
  can: CODEX_DECLARATION.can,
  inherits: CODEX_INHERITS,
  home: {
    host: codexHome,
    named: (config) => setsFolderVariable(config, 'CODEX_HOME'),
    signIn: codexSignInCopy(() => codexProgramOf(o.harnessBin)),
    taken: codexRecordsTaken,
  },
  reads: () => codexProgramReads(codexProgramOf(o.harnessBin)),
  command: (r, io) => ({
    cmd: io?.program ?? 'codex',
    args: codexExecArgs(r, io),
    ...(r.config?.env || r.sessionFolder !== undefined ? { env: { ...r.config?.env, ...homeEnv(r) } } : {}),
    ranIn: sandboxOf(r),
  }),
  refuses: (task) => {
    const { permissionMode, effort, disallowedTools, allowedTools, mcp } = task.config ?? {};
    if (permissionMode !== undefined && permissionMode !== 'bypassPermissions' && !CODEX_SANDBOXES.includes(permissionMode)) {
      return `\`permissionMode: ${permissionMode}\` is not a sandbox Codex has. Its modes are: ${CODEX_SANDBOXES.join(', ')} (and bypassPermissions, meaning danger-full-access).`;
    }
    if (effort !== undefined && !CODEX_EFFORTS.includes(effort)) {
      return `\`effort: ${effort}\` is not a reasoning effort Codex has. Its efforts are: ${CODEX_EFFORTS.join(', ')}.`;
    }
    if (disallowedTools?.length) {
      return `\`disallowedTools: ${JSON.stringify(disallowedTools)}\` is a deny list, and Codex has no tool list to take from: one shell, fenced by its sandbox. The sandbox is \`permissionMode\` — \`read-only\` runs commands and writes nothing. Leave \`disallowedTools\` off a Codex task, and name the sandbox.`;
    }
    if (allowedTools?.length) {
      return `\`allowedTools: ${JSON.stringify(allowedTools)}\` is an allow list, and Codex has no tool list to allow from: one shell, fenced by its sandbox. The sandbox is \`permissionMode\` — \`workspace-write\` writes in the workspace and asks nobody. Leave \`allowedTools\` off a Codex task, and name the sandbox.`;
    }
    if (task.config?.budgetUsd !== undefined) {
      return `\`budgetUsd: ${task.config.budgetUsd}\` is a spend cap in dollars, and \`codex exec\` has none: it takes no such flag, and reports no cost to cap. Leave \`budgetUsd\` off a Codex task, or file it on \`claude\`, which ends a session at its cap.`;
    }
    if (task.config?.claude !== undefined) {
      return `\`claude: ${JSON.stringify(task.config.claude)}\` gives Claude Code flags of its own, and \`codex exec\` is not Claude Code. Leave \`claude\` off a Codex task, and say what the session must know in its brief.`;
    }
    const mounted = codexMountRefusal(task);
    if (mounted) return mounted;
    return sseRefusal(mcp);
  },
  readOutput: codexOutput,
  streams: true,
  partials: codexPartials,
  transcript: { file: codexRolloutFile, events: codexRolloutEvents, records: codexRecords, unread: codexCompressedRollout },
  noChannel:
    '`codex exec` reads its prompt once and takes nothing while it runs: there is no channel into a running Codex session. Continue its thread with a new task that carries the words, its `resumeFrom` naming this session (`ae file`).',
  start: CODEX_START,
  prepare: (r, _own, inherited) => {
    const program = codexProgramOf(o.harnessBin);
    return { ...codexPrepare(r, inherited, o.signInMs ?? CODEX_SIGN_IN_MS, program), program };
  },
  inHarnessBin: (harnessBin) => codexHarness({ ...o, harnessBin }),
});

/** Codex as the runtime ships it (`codexHarness`). */
export const codex: HarnessSpec = codexHarness();
