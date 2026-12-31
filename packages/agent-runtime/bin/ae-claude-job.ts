#!/usr/bin/env node
/**
 * A Claude Code job's own process: one session run on the Agent SDK's `query()`, whether or not a daemon holds the attached
 * sessions. The worker (`bin/ae-worker.ts`) spawns this as it spawns any harness — a command, a cwd, an exit code — and this is
 * the harness: it reads the spawn request the runner wrote for it (`HarnessSpec.needsRequest`), runs the session with the very
 * options an attached session is given (`attachedOptions`), and prints each of the SDK's messages as one JSON line on its stdout,
 * the stream every reader of a job reads (`claudeStreamOutput`, `claudeStreamKept`, `claudePartials`) — the same lines
 * `claude -p --output-format stream-json --verbose --include-partial-messages` printed for every run a former runtime stored.
 *
 * So the job keeps everything the layers above it read — its run file and lease, its capture, its live follow, its transcript, its
 * usage, `say`, `stop` and its denials — and gains the one translation of a task into a session this runtime has.
 *
 * Plain, like the worker, but for the one import that is the point of it: the runtime's own Claude translation. In particular:
 *
 * - Its input is the stdin the worker writes: the brief's line first, then each word a person says (`claudeJobSpec.input.line`),
 *   each pushed on the SDK's streaming prompt as a user message of its own. The prompt ends when stdin ends, which the worker does
 *   at the session's `result` line (`closesOn`), and the session ends with it — a job is one prompt.
 * - `permissionPrompts: 'none'` (`sdk.d.ts:2395`) is what `--permission-prompts none` was: nobody is here to ask, so a call that
 *   would prompt is denied at once and the session carries on, and Claude Code prints the `system`/`permission_denied` line the
 *   readers count as a denial. `canUseTool` is never called, so no decision of this process can be left in flight when it dies.
 * - The SDK is given no `spawnClaudeCodeProcess`: unlike a holder, which detaches its children so a let-go leaves a group to kill,
 *   this process must leave Claude Code in its own process group, which is the group the worker kills on a stop.
 * - `AE_CLAUDE_EXECUTABLE` is the Claude Code to run, where the engine names one (`EngineOptions.claudeExecutable`, or the
 *   `<harnessBin>/claude` its spawn found); absent, the SDK's own bundled one, else the `claude` on PATH (`claudeExecutableOf`).
 * - Where the task asks for a bridge to claude.ai (`claude.remoteControl`), it is opened on the session's `system`/`init` message
 *   (`bridgeDue`), through the one door to the SDK's undeclared control request (`enableBridge`), with `keepSessionOnExit: false`:
 *   the job's claude.ai session ends with it. What it came to — the link and its facts, or why there is none — is written to the
 *   bridge file the runner named (`io.bridgeFile`), and each `bridge_state` the stream says after is written on it too
 *   (`bridgeStateOf`), so the runner's look reads the bridge off the file (`claudeCodeOps`), never off this process's memory. The
 *   request is awaited before the next message is printed: a job's one turn ends after its bridge is up, as measured on Agent SDK
 *   0.3.308 (`docs/harness.md`, *The claude.ai bridge*). No bridge never fails the job: the session runs on, and the file says why.
 * - Where the task asks for Code Mode (`claude.codeMode`, experimental), `attachedOptions` switches it on in the session's settings, and
 *   the session's messages are watched for the refusal Claude Code says before its `init` (`codeModeWatch`): Claude Code that cannot give
 *   it starts with the ordinary tools, and the job is ended with its reason and text on stderr, exit 1, rather than run as not asked. A
 *   continued session started without Code Mode, which Claude Code says goes on with the ordinary tools (no reason given), goes on: its
 *   words are put on stderr, which the worker tees into the run's log, and the job is not ended.
 * - Where the runner names a hold file and the store's sessions' drain (`io.holdFile`, `io.drainFile`), the job is held by that drain as an
 *   attached session is by its holder's (`jobHoldOf`, `src/harness/claude/job-hooks.ts`, through what the two share in `job-hold.ts`): a
 *   call in flight when it is put finishes, and the next call of the main thread waits at its `PreToolUse` hook (the SDK's
 *   `HookCallbackMatcher`, its timeout `HOOK_HOLD_S`) until it is lifted; a sub-agent's call is never held. The drain is read off its file
 *   on every poll (`io.holdPollMs`) and at every new call, and the hold file says what the job is doing about it (`calling`, `draining`,
 *   `heldBack`). Past the drain's grace with a call in flight, or past its `at` plus `io.holdMs`, the job parks: `parked` on its hold file,
 *   with the call it cut, then the SDK's `Query.interrupt()` and the end of its prompt (`inputOf`'s `close`), so Claude Code prints the
 *   turn it cut as a result and saves its running total as it exits, which a resume carries on — never a kill, which saves nothing. Absent
 *   either file, the job has no hooks and is never held. Parked or not, it leaves as its last result says: a cut turn's is an error.
 * - Where the runner names a heard file (`io.heardFile`), the run's own, the newest `rate_limit_event` the session received is kept there
 *   (`keepHeard`, `src/harness/claude/heard.ts`): what the plan's windows are at. The runner's look copies it to the store's, which a
 *   token's quota reads.
 * - Where a local MCP server names a secret, its value came in this process's environment (`mcpSecretsHanded`): it is taken out before the
 *   options are built (`mcpSecretsTaken`), so the session's own environment, which is a copy of this one, never holds it.
 * - Where Claude Code refuses to start the session, its result says why (`startup_failure_reason`), and the job ends with that reason in
 *   words that say what to do on stderr (`startupRefusalOf`): the updated Consumer Terms unanswered, among them, which no retry clears.
 *
 * Leaves 0 when the session's last result is no error, and 1 — with the reason on stderr, which the worker tees into the run's log
 * — when it is one, when the messages end with no result at all, when the request cannot be read, and when the options cannot be
 * built (`attachedOptions` refuses a flag given twice and the two prompt files together, in words that say what to do). It leaves
 * only once its stdout is on the worker's pipe: a line printed and dropped would be a session that said something nobody read.
 *
 * argv: <requestFile>  — JSON: { request: SpawnRequest, io: HarnessIO } (`bridgeFile`, `heardFile`, `holdFile`, `drainFile`, `holdMs`,
 *   `holdPollMs`)
 */
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import readline from 'node:readline';
import { query, type SDKMessage } from '@anthropic-ai/claude-agent-sdk';
import { attachedOptions } from '../src/harness/claude/session-options.ts';
import { bridgeDue, bridgeStateOf, enableBridge, type AttachedBridge } from '../src/harness/claude/session-bridge.ts';
import { bridgeAsked, codeModeAsked } from '../src/harness/claude/vocabulary.ts';
import { codeModeWatch } from '../src/harness/claude/code-mode.ts';
import { JOB_HOLD_MS, JOB_HOLD_POLL_MS } from '../src/harness/claude/job-hold.ts';
import { keepHeard } from '../src/harness/claude/heard.ts';
import { startupRefusalOf } from '../src/harness/claude/startup-failure.ts';
import { jobHoldOf, type HoldIO } from '../src/harness/claude/job-hooks.ts';
import { replaceFile } from '../src/core/replace.ts';
import { mcpSecretsTaken } from '../src/harness/secret-env.ts';
import { claudeExecutableOf } from '../src/harness/mcp-sign-in.ts';
import type { SpawnRequest } from '../src/harness/seam.ts';
import { type Block, openingOf, pictureBlocks } from '../src/harness/claude/pictures.ts';

/** Why the session cannot go on, thrown so that whatever is printed is flushed before the process leaves. */
class Refused extends Error {}

/**
 * The session's input: a user message per line the worker writes, read in order, ending when stdin ends. A line that is no user
 * message of the shape `claudeJobSpec.input.line` writes is passed over rather than taken for one: the worker writes nothing else
 * on it, and a line torn mid-write is no message.
 */
const inputOf = (pictures: readonly Block[]) => {
  let first: readonly Block[] | undefined = pictures.length ? pictures : undefined;
  const items: string[] = [];
  let wake: (() => void) | undefined;
  let closed = false;
  const ring = () => {
    wake?.();
    wake = undefined;
  };
  const lines = readline.createInterface({ input: process.stdin });
  lines.on('line', (text) => {
    let said: unknown;
    try {
      said = JSON.parse(text);
    } catch {
      return;
    }
    const content = (said as { type?: unknown; message?: { content?: unknown } })?.message?.content;
    if ((said as { type?: unknown }).type !== 'user' || typeof content !== 'string') return;
    items.push(content);
    ring();
  });
  lines.on('close', () => {
    closed = true;
    ring();
  });
  return {
    /** Ends the prompt here, whatever stdin still brings: the session ends once its turn in flight has printed its result. */
    close: () => {
      closed = true;
      lines.close();
      ring();
    },
    async *[Symbol.asyncIterator]() {
      for (;;) {
        for (let content = items.shift(); content !== undefined; content = items.shift()) {
          const said = first === undefined ? content : openingOf(content, first);
          first = undefined;
          yield {
            type: 'user' as const,
            uuid: randomUUID(),
            message: { role: 'user' as const, content: said },
            parent_tool_use_id: null,
            session_id: '',
          };
        }
        if (closed) return;
        await new Promise<void>((r) => (wake = r));
      }
    },
  };
};

/** What the runner wrote for this job at its spawn: the request whole, and the files it named for it (`HarnessIO`). */
type Requested = { request: SpawnRequest; io: { bridgeFile?: string; heardFile?: string; hold?: HoldIO } };

/** `value` where it is a whole number of milliseconds above 0; `otherwise` where it is absent or anything else. */
const msOr = (value: unknown, otherwise: number) =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : otherwise;

/**
 * The spawn request the runner wrote at `at`, whole, the bridge file and the heard file it named, where it named them, and the hold,
 * where it named both a hold file and the sessions' drain: its bound and poll as the request gives them (`holdMs`, `holdPollMs`), the
 * shipped ones otherwise.
 */
const requestAt = (at: string | undefined) => {
  if (!at)
    throw new Refused('no spawn request file was given. The runner writes one for a spec with `needsRequest` and names it on the argv.');
  try {
    const read = JSON.parse(fs.readFileSync(at, 'utf8')) as {
      request: SpawnRequest;
      io?: { bridgeFile?: unknown; heardFile?: unknown; holdFile?: unknown; drainFile?: unknown; holdMs?: unknown; holdPollMs?: unknown };
    };
    const { bridgeFile, heardFile, holdFile, drainFile, holdMs, holdPollMs } = read.io ?? {};
    return {
      request: read.request,
      io: {
        ...(typeof bridgeFile === 'string' ? { bridgeFile } : {}),
        ...(typeof heardFile === 'string' ? { heardFile } : {}),
        ...(typeof holdFile === 'string' && typeof drainFile === 'string'
          ? { hold: { holdFile, drainFile, holdMs: msOr(holdMs, JOB_HOLD_MS), holdPollMs: msOr(holdPollMs, JOB_HOLD_POLL_MS) } }
          : {}),
      },
    };
  } catch (e) {
    throw new Refused(`${at} is not a spawn request this runtime reads (${(e as Error).message}).`);
  }
};

/** Writes `bridge` whole on `file`, through a file beside it renamed over it (`replaceFile`), so a look never reads half of it. */
const writeBridge = (file: string, bridge: AttachedBridge) => void replaceFile(file, JSON.stringify(bridge));

/**
 * The job's bridge, as the session's messages bring it: opened on the message `bridgeDue` names, once, and its state kept from each
 * `bridge_state` after. Nothing where the task asked for none, or the runner named no file to write it on.
 */
const bridgeOf = (request: SpawnRequest, file: string | undefined) => {
  if (!bridgeAsked(request) || file === undefined) return async (_q: unknown, _m: unknown) => {};
  let bridge: AttachedBridge | undefined;
  return async (q: unknown, m: unknown) => {
    if (bridge === undefined && bridgeDue(m)) {
      bridge = await enableBridge(q, request.name, { keepSessionOnExit: false });
      writeBridge(file, bridge);
      return;
    }
    const state = bridgeStateOf(m);
    if (bridge?.url !== undefined && state !== undefined) {
      bridge = { ...bridge, state };
      writeBridge(file, bridge);
    }
  };
};

/** Writes `text` and answers once it is on the pipe, so nothing printed is dropped by the exit after it. */
const flushed = (to: NodeJS.WriteStream, text: string) =>
  new Promise((done) => {
    to.write(text, () => done());
  }) satisfies Promise<void>;

/** What keeps a `rate_limit_event` of the session on the heard file the runner named (`keepHeard`); nothing where it named none. */
const heardBy = (file: string | undefined) => (m: SDKMessage) => {
  if (file !== undefined && m.type === 'rate_limit_event') keepHeard(file, m.rate_limit_info, Date.now());
};

/** Throws `Refused` with why Claude Code refused the session its start, where `m` is the result that says so (`startupRefusalOf`). */
const startRefused = (m: SDKMessage) => {
  const refused = startupRefusalOf(m);
  if (refused !== undefined) throw new Refused(refused);
};

/** What an error in the session's messages comes to: a refusal as it says, any other as the session's end where no result came. */
const endedBy = (e: unknown, failed: boolean | undefined) => {
  if (e instanceof Refused) throw e;
  if (failed === undefined) throw new Refused(`the session ended in an error: ${(e as Error).message}`);
};

/** The session run to its end; answers whether its last result was an error. Throws `Refused` in words for anything else. */
const ran = async ({ request: read, io }: Requested) => {
  const abort = new AbortController();
  for (const sig of ['SIGTERM', 'SIGINT'] as const) process.on(sig, () => abort.abort());
  const executable = claudeExecutableOf(process.env.AE_CLAUDE_EXECUTABLE);
  let request;
  let given;
  try {
    request = mcpSecretsTaken(read, process.env);
    given = attachedOptions(request, process.env);
  } catch (e) {
    throw new Refused((e as Error).message);
  }
  let pictures: Block[];
  try {
    pictures = pictureBlocks(request);
  } catch (e) {
    throw new Refused((e as Error).message);
  }
  const input = inputOf(pictures);
  let ends: () => void = () => {};
  const hold = io.hold === undefined ? undefined : jobHoldOf(io.hold, () => ends());
  const session = query({
    prompt: input,
    options: {
      ...given,
      permissionPrompts: 'none',
      abortController: abort,
      ...(hold ? { hooks: hold.hooks } : {}),
      ...(executable ? { pathToClaudeCodeExecutable: executable } : {}),
    },
  });
  ends = () =>
    void Promise.resolve()
      .then(() => session.interrupt())
      .catch(() => undefined)
      .finally(() => input.close());
  const polls = hold && io.hold ? setInterval(hold.look, io.hold.holdPollMs) : undefined;
  hold?.look();
  const bridged = bridgeOf(request, io.bridgeFile);
  const heard = heardBy(io.heardFile);
  let failed: boolean | undefined;
  const codeMode = codeModeWatch(
    codeModeAsked(request),
    (why) => {
      ends();
      throw new Refused(why);
    },
    (words) => process.stderr.write(`[ae-claude-job] ${words}\n`),
  );
  try {
    for await (const m of session as AsyncIterable<SDKMessage>) {
      await flushed(process.stdout, `${JSON.stringify(m)}\n`);
      await bridged(session, m);
      codeMode(m);
      heard(m);
      if (m.type === 'result') failed = m.is_error === true;
      startRefused(m);
    }
  } catch (e) {
    endedBy(e, failed);
  } finally {
    clearInterval(polls);
  }
  if (failed === undefined) throw new Refused('the session ended with no result line, so nothing says how it went.');
  return failed;
};

try {
  process.exitCode = (await ran(requestAt(process.argv[2]))) ? 1 : 0;
} catch (e) {
  await flushed(process.stderr, `[ae-claude-job] ${e instanceof Refused ? e.message : String(e)}\n`);
  process.exitCode = 1;
}
process.exit(process.exitCode);
