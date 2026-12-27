/**
 * Claude Code's quota: the Agent SDK asked its usage question (`claudeQuota`). No prompt is sent, so no model is called and no token
 * spent; it answers in about a second with the plan's limits as claude.ai's usage endpoint reports them. Each ask opens a query of its
 * own and closes it: nothing is kept between asks, and a caller that reads often keeps the answer itself, since the endpoint behind it
 * is reported to refuse an account that asks in bursts.
 *
 * The SDK's method for it says in its name that it may change, so it has one call site, `sdkUsageAsk` here, and `UsageAsk` is the seam
 * a test stands in for.
 */
import os from 'node:os';
import { query, type SDKUserMessage } from '@anthropic-ai/claude-agent-sdk';
import { Effect, Predicate } from 'effect';
import type { HarnessQuota, HeardQuota } from '../seam.ts';
import { readHeard } from './heard.ts';
import { claudeExecutableOf } from '../mcp-sign-in.ts';
import { programIn } from '../harness-bin.ts';
import { withoutTelemetry } from '../telemetry.ts';

/** How long an ask may take before it is given up on, and its query closed. */
const QUOTA_TIMEOUT_MS = 15_000;

/**
 * What a Claude Code session hands its children, as 2.1.278 does (read off a session's own environment): a process started from one would
 * otherwise start the ask as that session's child. Named, not matched by prefix: the rest of `CLAUDE*` is how the asked claude signs in
 * and whom it asks (`CLAUDE_CONFIG_DIR`, `CLAUDE_CODE_OAUTH_TOKEN`…), as it is for the engine's workers.
 */
const SESSION_KEYS = new Set([
  'AI_AGENT',
  'CLAUDECODE',
  'CLAUDE_CODE_CHILD_SESSION',
  'CLAUDE_CODE_ENTRYPOINT',
  'CLAUDE_CODE_EXECPATH',
  'CLAUDE_CODE_MESSAGING_SOCKET',
  'CLAUDE_CODE_MESSAGING_TOKEN',
  'CLAUDE_CODE_SESSION_ATTENDED',
  'CLAUDE_CODE_SESSION_ID',
  'CLAUDE_CODE_SSE_PORT',
  'CLAUDE_EFFORT',
  'CLAUDE_JOB_DIR',
  'CLAUDE_PID',
]);

/**
 * The environment an ask runs in: `env`, without what a Claude Code session hands its children (`SESSION_KEYS`).
 * @param env The environment to take from; this process's unless given.
 */
export function usageEnv(env: NodeJS.ProcessEnv = process.env) {
  return Object.fromEntries(Object.entries(env).filter(([key]) => !SESSION_KEYS.has(key)));
}

/**
 * The variable a job's own process reads for the Claude Code it runs (`bin/ae-claude-job.ts`): the engine's `claudeExecutable` where it
 * names one (`claudeJobSpec`), and otherwise whatever the engine's own environment holds, which every job inherits.
 */
export const EXECUTABLE_VARIABLE = 'AE_CLAUDE_EXECUTABLE';

/**
 * Which Claude Code an ask drives: the one the sessions run. The engine's `claudeExecutable` where one is `named`; else the one `env`
 * names as `EXECUTABLE_VARIABLE`, which a job inherits from the engine and runs; else `undefined`: `claudeQuota` then asks the one in
 * the engine's `harnessBin` where there is one, as a job's spawn does, and otherwise the Agent SDK's own — the native CLI it bundles for
 * this platform. Never resolved on PATH: a `claude` there may be another version, or signed in as another account. Pure.
 * @param named The engine's `claudeExecutable`; absent where it names none.
 * @param env The environment read for `EXECUTABLE_VARIABLE`; this process's unless given.
 */
export const quotaExecutable = (named: string | undefined, env: NodeJS.ProcessEnv = process.env) =>
  named ?? (env[EXECUTABLE_VARIABLE] || undefined);

/**
 * The SDK options an ask opens its query with. No prompt is sent, so what is asked for is what a usage question needs and nothing a
 * session needs: the system's temporary directory to run in; `env` (this process's environment by default) without a session's keys
 * (`usageEnv`) or its telemetry (`withoutTelemetry`), given whole since `env` replaces the child's environment rather than adding to it;
 * no session written, should a version write one for a session that never had a turn; no MCP server but one named here (none); and none
 * of the user's settings, which load plugins and their hooks and sync skills to disk on each start. `command` is the Claude Code to ask
 * (`quotaExecutable`), and where it is `undefined` the option is left off, so the SDK drives its own, as a job does.
 * @param command The Claude Code to ask; absent, the SDK's own.
 * @param env The environment the ask runs in, before its session keys and telemetry are taken out; this process's unless given.
 */
export const usageOptions = (command?: string, env: NodeJS.ProcessEnv = process.env) => ({
  cwd: os.tmpdir(),
  env: withoutTelemetry(usageEnv(env)),
  persistSession: false,
  strictMcpConfig: true,
  settingSources: [],
  ...(command === undefined ? {} : { pathToClaudeCodeExecutable: command }),
});

/**
 * One ask of Claude Code's usage, as `claudeQuota` puts it: `usage` answers the question once, asked as the SDK's method is, and
 * `close` lets the query go, whatever came of it. A test stands in for it.
 */
type UsageAsk = {
  readonly usage: (opts: { skipBehaviors: boolean }) => Promise<unknown>;
  readonly close: () => Promise<void>;
};

/** How an ask is opened: over the Claude Code named, the Agent SDK's own when it is `undefined` (`quotaExecutable`). */
export type OpenUsage = (command: string | undefined) => UsageAsk;

/**
 * The input of an ask's query: it yields no message, and ends only once the ask is done with it. A query whose input has ended closes
 * the child's stdin, on which Claude Code exits — so the question would race the exit were the input to end at once.
 */
export const heldInput = () => {
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  const next = async () => {
    await held;
    return { done: true, value: undefined } satisfies IteratorResult<SDKUserMessage, undefined>;
  };
  return { prompt: { [Symbol.asyncIterator]: () => ({ next }) }, release } satisfies {
    prompt: AsyncIterable<SDKUserMessage>;
    release: () => void;
  };
};

/**
 * The ask as the Agent SDK takes it (the one call site of its usage method): a query opened for the question alone (`usageOptions`), in
 * `env`,
 * asked what it is handed, and closed with its input. `claudeQuota` asks `skipBehaviors: true`: the plan's limits need none of the scan
 * of local transcripts the answer's behaviours section would cost.
 */
const sdkUsageAsk = (env: NodeJS.ProcessEnv) =>
  ((command) => {
    const input = heldInput();
    const q = query({ prompt: input.prompt, options: usageOptions(command, env) });
    return {
      usage: (opts) => q.usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET(opts),
      close: async () => {
        input.release();
        await q.return(undefined);
      },
    };
  }) satisfies OpenUsage;

const finiteOf = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) ? n : null);

/**
 * Every limit of Claude Code's `rate_limits` with a finite utilization in percent, in its order: null ones and the rest are left out.
 * The one-decimal `utilization_precise` (SDK 0.3.335) is read where it is finite, as precise as the windows a session hears, and the
 * whole-number `utilization` otherwise.
 */
function limitsOf(limits: Record<string, unknown>) {
  return Object.entries(limits).flatMap(([key, w]) => {
    if (!Predicate.isObject(w)) return [];
    const used = finiteOf(w.utilization_precise) ?? finiteOf(w.utilization);
    if (used === null) return [];
    const at = typeof w.resets_at === 'string' ? Date.parse(w.resets_at) : NaN;
    return [{ key, usedPercentage: used, resetsAt: Number.isFinite(at) ? new Date(at).toISOString() : null }];
  });
}

const subscriptionOf = (usage: Record<string, unknown>) => (typeof usage.subscription_type === 'string' ? usage.subscription_type : null);

/**
 * The variable by which a token made by `claude setup-token` signs in. Claude Code gives such a token the `user:inference` scope
 * alone, and answers `get_usage` with `rate_limits_available: false` without asking the usage endpoint, since it lacks `user:profile`
 * (read off 2.1.322 and measured: `docs/harness.md`, *The quota of a token*) — the same answer as no subscription at all.
 */
export const TOKEN_VARIABLE = 'CLAUDE_CODE_OAUTH_TOKEN';

/**
 * What the SDK's usage answer says, asked in `env`: the plan's limits and its subscription, no plan, a token that cannot read the plan
 * (`token`: no plan limits where `env` signs in by `TOKEN_VARIABLE`, with what its sessions last `heard` of them), a plan the usage
 * service gave nothing for, or why it cannot be read. Pure. The SDK resolves the control response's `response` — the usage itself — so
 * this reads that and not the control response around it, which only the SDK sees. A plan whose `rate_limits` are null is
 * `unanswered`, as the SDK's type for this answer says: "or null when unavailable".
 * @param usage The usage the SDK resolved, undecoded.
 * @param env The environment the ask ran in, read for `TOKEN_VARIABLE`; empty unless given.
 * @param program The Claude Code asked, as a path a person types to run it by hand; null where none can be named.
 * @param heard What the store's sessions last heard of the plan, carried on a `token` answer; null where nothing was.
 */
export function quotaOfUsage(usage: unknown, env: NodeJS.ProcessEnv = {}, program: string | null = null, heard: HeardQuota | null = null) {
  if (!Predicate.isObject(usage)) return { kind: 'unknown', what: 'its response is not an object' } satisfies HarnessQuota;
  if (usage.rate_limits_available === false)
    return (env[TOKEN_VARIABLE] ? { kind: 'token', program, heard } : { kind: 'no-plan', program }) satisfies HarnessQuota;
  if (usage.rate_limits_available !== true) return { kind: 'unknown', what: 'it has no rate_limits_available' } satisfies HarnessQuota;
  if (usage.rate_limits === null) return { kind: 'unanswered', subscription: subscriptionOf(usage) } satisfies HarnessQuota;
  if (!Predicate.isObject(usage.rate_limits)) return { kind: 'unknown', what: 'its rate_limits are not an object' } satisfies HarnessQuota;
  return { kind: 'windows', limits: limitsOf(usage.rate_limits), subscription: subscriptionOf(usage) } satisfies HarnessQuota;
}

/**
 * What an error the SDK throws carries of how it went: the class it names it, and a child's exit code or the signal that killed it,
 * each where there was one.
 */
type SdkError = { errorClass?: unknown; exitCode?: unknown; signal?: unknown; message?: unknown };

/**
 * How the SDK joins a child's stderr to the message of a process that exited badly or was killed (read off 0.3.316, 0.3.322,
 * 0.3.323, 0.3.325, 0.3.333, 0.3.336, 0.3.337, 0.3.353, 0.3.354 and 0.3.358, unchanged).
 */
const STDERR_TAIL = '. stderr: ';

/**
 * What Claude Code itself said, read off an SDK message: the last line of the stderr tail the SDK appends (`STDERR_TAIL`), or of the
 * message where it appended none — a control request Claude Code refused says its own words there, with no child to have failed.
 */
const saidIn = (message: string) => {
  const at = message.indexOf(STDERR_TAIL);
  const tail = at < 0 ? message : message.slice(at + STDERR_TAIL.length);
  return tail.trim().split('\n').pop()?.trim() ?? '';
};

/**
 * Why an ask that threw has no answer. Claude Code refusing the question — a version whose control request this is not — is `unknown`,
 * in its own words; no Claude Code to ask is `missing`; anything else is `failed`, with the exit code or the signal the SDK read where
 * it read one, and what the child said on its stderr (`saidIn`).
 * @param error What the ask threw, undecoded.
 * @param program The Claude Code asked, as a path a person types to run it by hand; null where none can be named.
 */
export function quotaOfRefusal(error: unknown, program: string | null = null) {
  const { errorClass, exitCode, signal, message } = (Predicate.isObject(error) ? error : {}) as SdkError;
  const said = saidIn(typeof message === 'string' ? message : String(error));
  if (errorClass === 'executable_not_found') return { kind: 'missing' } satisfies HarnessQuota;
  if (errorClass === 'control_request_failed')
    return { kind: 'unknown', what: `it refused the request (${said || 'no error given'})` } satisfies HarnessQuota;
  return {
    kind: 'failed',
    code: typeof exitCode === 'number' ? exitCode : null,
    signal: typeof signal === 'string' ? signal : null,
    said,
    program,
  } satisfies HarnessQuota;
}

/**
 * How an ask that could not be opened reads: `cause` thrown by the open itself, before any process started, over the Claude Code
 * `named` (`quotaExecutable`). With none named, the SDK looks for its own bundled CLI as it opens the query, and throws, in words and
 * with no `errorClass`, when the platform's package is not installed (`npm install --omit=optional`, a platform it ships none for): that
 * is `missing`. The SDK's other throws at that point are checks of options, which an ask's (`usageOptions`) are not made to trip. With
 * one named, the SDK throws nothing for its absence there (it fails the spawn, read by `quotaOfRefusal`), so a throw is read as any
 * other refusal.
 */
const quotaOfUnopened = (cause: unknown, named: string | undefined, program: string | null) =>
  (named === undefined ? { kind: 'missing' } : quotaOfRefusal(cause, program)) satisfies HarnessQuota;

/** An ask that threw before its query was open, told apart from one whose question was refused. */
class Unopened {
  readonly cause: unknown;
  constructor(cause: unknown) {
    this.cause = cause;
  }
}

/**
 * Ask Claude Code for the plan's usage: the Claude Code the sessions run (`quotaExecutable` of `command`, the engine's `claudeExecutable`,
 * and of `env`, this process's environment by default, else `<harnessBin>/claude` where it exists), read at each ask. Open a query
 * for the question (`sdkUsageAsk`, or the `ask` given), put it, and read what it answers (`quotaOfUsage`), how it refused
 * (`quotaOfRefusal`), or why it could not be opened (`quotaOfUnopened`), each answer a person meets by running Claude Code by hand
 * naming the one asked as a path to type (`program`: `claudeExecutableOf`, the one named, else `<harnessBin>/claude`, else the SDK's
 * own bundled CLI, else the one on PATH). The query is taken in the ask's scope and closed as it closes, whatever ends it: an
 * outcome, the timeout (`timeoutMs`, `QUOTA_TIMEOUT_MS` by default), or an interruption. Never fails: every way it can go is a
 * `HarnessQuota`, and no Claude Code to ask is `missing`: the one named is not there, or the SDK bundles none for this platform. A
 * `token` answer carries the newest event the store's sessions heard, read off `heardFile` as the answer comes (`readHeard`), none
 * where no file is named.
 */
export const claudeQuota = ({
  command,
  timeoutMs = QUOTA_TIMEOUT_MS,
  env = process.env,
  ask = sdkUsageAsk(env),
  harnessBin,
  heardFile,
}: {
  command?: string;
  timeoutMs?: number;
  env?: NodeJS.ProcessEnv;
  ask?: OpenUsage;
  harnessBin?: string;
  heardFile?: string;
} = {}) =>
  Effect.suspend(() => {
    const executable = quotaExecutable(command, env) ?? programIn(harnessBin, 'claude');
    const program = claudeExecutableOf(executable, harnessBin) ?? null;
    return Effect.acquireRelease(Effect.try({ try: () => ask(executable), catch: (cause) => new Unopened(cause) }), (open) =>
      Effect.promise(() => open.close().catch(() => undefined)),
    ).pipe(
      Effect.flatMap((open) => Effect.tryPromise({ try: () => open.usage({ skipBehaviors: true }), catch: (cause) => cause })),
      Effect.match({
        onSuccess: (usage) => quotaOfUsage(usage, env, program, heardFile === undefined ? null : readHeard(heardFile)),
        onFailure: (cause) =>
          cause instanceof Unopened ? quotaOfUnopened(cause.cause, executable, program) : quotaOfRefusal(cause, program),
      }),
      Effect.scoped,
      Effect.timeoutOrElse({
        duration: timeoutMs,
        orElse: () => Effect.succeed<HarnessQuota>({ kind: 'timeout', ms: timeoutMs, program }),
      }),
    );
  }) satisfies Effect.Effect<HarnessQuota>;
