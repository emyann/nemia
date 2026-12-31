/**
 * A stand-in for Claude Code as the Agent SDK runs it (`pathToClaudeCodeExecutable`), speaking the SDK's stdio protocol as
 * `@anthropic-ai/claude-agent-sdk` 0.3.358 does: control requests both ways (`initialize`, `hook_callback`, `can_use_tool`,
 * `interrupt`, `remote_control`, `get_usage` — that one answered by `usageAnswer` from the recorded answer `STANDIN_USAGE` names,
 * after `STANDIN_USAGE_MS`), and stream-json lines out. What it does is its plan, `STANDIN_PLAN` (`Plan`), and what it saw it
 * writes into `STANDIN_DIR`: `argv.jsonl` (each start's arguments), `initialize.jsonl` (each `initialize` request's payload, the
 * system prompt the SDK sends included), `said.jsonl` (each user message's text), `asked.jsonl` (each hook it asked, as it asks),
 * `answers.jsonl` (each answer to a control request it sent), `taken.jsonl` (each control request the SDK sent it, by subtype, with
 * what it carried), `env.json` (the environment it was started with, whole) and `pid` (its own, on each start). It answers
 * `auth status` first, as `STANDIN_AUTH` says, before any of it (`auth.jsonl`).
 *
 * `STANDIN_POST_LOG` has it post one `api_request` log to the collector its own environment names, before its result, as Claude
 * Code exports from the environment it is given (`postLog`).
 *
 * Its session id is `stand-in-session`, its plan's `id` where it gives one, or the one `--resume=<id>` names, as the SDK writes it.
 *
 * Its cost is Claude Code's as the SDK documents `total_cost_usd` (`sdk.d.ts:7040-7042`) and `docs/harness.md` measures it: a running
 * total of this process, each turn charged its plan's `cost` as it starts — so an interrupted turn has spent it — and each result
 * printing the total so far. Once its stdin ends, after the turn an interrupt cut prints its result, it saves that total as a
 * `cost-state` line in `cost-state.jsonl` of its folder, where Claude Code saves one in its transcript; a `--resume=<id>` starts
 * from the last total saved for that session, and a process killed saves nothing, so its resume starts from nothing.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';

/**
 * What the stand-in does after each user message, in order: `deny`, print a `permission_denied` line for that tool; `ask`, send a
 * `can_use_tool` request for that tool, its input `askInput` and its other fields `askOptions`, under the call id `asked-<n>`, the n-th
 * such request of the process — and an interrupt that comes while it waits ends the turn with the request unanswered, its answer noted
 * whenever it comes, as Claude Code leaves a prompt it is cut in; `call`, run that tool, its `PreToolUse` hooks asked first, held until
 * the file `release` appears in its folder or until an `interrupt` request comes, which ends the turn with that call still held and
 * unanswered, as Claude Code leaves it; `nested`, once the file `nest` appears, ask the `PreToolUse` hooks of a second call of that
 * tool, while `call`'s is still in flight and before its release, carrying `agent_id` as a sub-agent's call does where `fromSubAgent` —
 * or, with no `call`, while no call of the main thread is in flight, as a background sub-agent's call comes; `next`, once `call` is
 * over and the file `next` appears, a second call of that tool (`call-next`), its `PreToolUse` hooks asked and the call held until the
 * file `release-next` appears or an interrupt comes, as `call` is; `hold`, wait until the file `end` appears, or until an `interrupt`
 * request comes; then its result, `output` as its `structured_output`, and `cost` what the turn adds to the running total its
 * `total_cost_usd` prints (0.01 when absent).
 *
 * `stream` makes it print, before its result and only when its argv carries `--include-partial-messages` — the argument the SDK
 * passes for `includePartialMessages` — a message begun, a text block opened, one piece of text, then, once the file `more` appears
 * in its folder, a second piece and the block written whole; interrupted at `more`, it prints neither, so its open block is left for
 * the result to close. `transcript` has it write what it said as a line of Claude Code's own transcript, under
 * `$CLAUDE_CONFIG_DIR/projects/stand-in/<sessionId>.jsonl`, before the result. `id` is the session id it answers under, so two
 * sessions of one test process keep their transcripts apart.
 *
 * `mcp` makes it act as Claude Code's MCP client for the remote servers its `initialize` request names (`mcpServers`, where the
 * SDK sends them from 0.3.333, not on argv) (https://code.claude.com/docs/en/mcp, *Use dynamic headers for authentication*):
 * `mcp.calls` times, once the file `mcp-call` appears in its folder, it posts to each such server's `url` with the server's
 * static `headers`, then the JSON its `headersHelper` printed laid over them — the helper run by `sh -c` once per connection, in
 * the session's cwd with `CLAUDE_CODE_MCP_SERVER_NAME` and `CLAUDE_CODE_MCP_SERVER_URL`, given up on after 10 seconds. A 401 or
 * 403 runs the helper again, reconnects and retries the call once. Each answer's status is a line of `mcp.jsonl`.
 *
 * `turns` says what it does after its first result: `one`, close its stdin as a job does, and `many`, keep it open and work each
 * further user message as another turn, as a session on streaming input does. `fold` works a message that came while a turn ran into
 * that turn instead, as Claude Code does for words pushed while a tool call runs: one result, listing every message it consumed on
 * `user_message_uuids`, and no turn of its own. A `$S` anywhere in the plan, or any one capital so written, is the value of its
 * variable `S`, where it has one: what a session says of a secret it was given.
 */
type Plan = {
  id?: string;
  stream?: boolean;
  transcript?: boolean;
  deny?: string;
  ask?: string;
  /** The input the `can_use_tool` request for `ask` carries; `{}` when none. */
  askInput?: unknown;
  /**
   * What else the `can_use_tool` request carries about its prompt, by the wire's names, as the pinned SDK's `sdk.mjs` reads them into
   * `CanUseTool`'s options: `title`, `display_name`, `description`, `decision_reason`, `blocked_path`, `permission_suggestions`
   * (its `suggestions`), `default_to_no` and `suppress_always_allow_rule`.
   */
  askOptions?: {
    title?: string;
    display_name?: string;
    description?: string;
    decision_reason?: string;
    blocked_path?: string;
    permission_suggestions?: unknown[];
    default_to_no?: boolean;
    suppress_always_allow_rule?: boolean;
  };
  call?: string;
  /** The `tool_input` the `PreToolUse` hooks of `call` are given; absent when none. */
  callInput?: unknown;
  nested?: string;
  fromSubAgent?: boolean;
  next?: string;
  hold?: boolean;
  fold?: boolean;
  output?: unknown;
  cost?: number;
  turns?: 'one' | 'many';
  /**
   * Start, as it starts, a process of its own that leaves its group and session (`setsid`) and ignores SIGTERM and SIGHUP, its pid in
   * `left` of its folder: what a command a session ran leaves behind, which only its scope still holds.
   */
  leave?: boolean;
  /** Call the remote MCP servers of the `initialize` request, `calls` times, each once the file `mcp-call` appears. */
  mcp?: { calls: number };
};

/**
 * `auth status`, as Claude Code answers it (`docs/harness.md`), before the SDK's protocol: `STANDIN_AUTH` unset or `in` signed in,
 * exit 0; `out` signed out, exit 1; `hang` nothing, until it is killed. Each ask is recorded in `auth.jsonl` of `STANDIN_DIR`, where
 * one is named, never in `argv.jsonl`.
 */
const answerAuth = async () => {
  if (process.env.STANDIN_DIR) {
    fs.appendFileSync(path.join(process.env.STANDIN_DIR, 'auth.jsonl'), `${JSON.stringify(process.argv.slice(2))}\n`);
  }
  const auth = process.env.STANDIN_AUTH ?? 'in';
  if (auth === 'hang') return new Promise<never>(() => setInterval(() => {}, 60_000));
  const loggedIn = auth !== 'out';
  process.stdout.write(`${JSON.stringify({ loggedIn, authMethod: loggedIn ? 'oauth_token' : 'none' })}\n`);
  return process.exit(loggedIn ? 0 : 1);
};
if (process.argv[2] === 'auth') await answerAuth();

const dir = process.env.STANDIN_DIR!;
const plan = JSON.parse((process.env.STANDIN_PLAN ?? '{}').replace(/\$([A-Z])\b/g, (as, name: string) => process.env[name] ?? as)) as Plan;
const argv = process.argv.slice(2);
const resumed = argv.find((a) => a.startsWith('--resume='))?.slice('--resume='.length);
const sessionId = resumed ?? plan.id ?? 'stand-in-session';
/** The mode its argv asked for, which its `init` line names as Claude Code's does (`permissionMode`): absent when none was asked. */
const mode = argv.find((a) => a.startsWith('--permission-mode='))?.slice('--permission-mode='.length) ??
  (argv.includes('--permission-mode') ? argv[argv.indexOf('--permission-mode') + 1] : undefined);
const note = (file: string, value: unknown) => fs.appendFileSync(path.join(dir, file), `${JSON.stringify(value)}\n`);
note('argv.jsonl', argv);
fs.writeFileSync(path.join(dir, 'pid'), String(process.pid));
fs.writeFileSync(path.join(dir, 'env.json'), JSON.stringify(process.env));
if (plan.leave) {
  const left = spawn('sh', ['-c', `trap '' TERM HUP; echo $$ > '${path.join(dir, 'left')}'; exec sleep 600`], {
    detached: true,
    stdio: 'ignore',
  });
  left.unref();
}

/** Where the stand-in saves its running total on a clean exit, a `cost-state` line per exit, as Claude Code's transcript keeps it. */
const COST_STATE = path.join(dir, 'cost-state.jsonl');

/** The running total of the session `id` saved by the last process of it that exited cleanly: nothing where none did. */
const savedCost = (id: string | undefined) => {
  if (id === undefined || !fs.existsSync(COST_STATE)) return 0;
  const saved = fs
    .readFileSync(COST_STATE, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l) as { sessionId: string; totalCostUSD: number })
    .filter((l) => l.sessionId === id);
  return (saved.at(-1)?.totalCostUSD ?? 0);
};

/** What this process's session has cost so far: a resume's saved total carried on, and each turn's `cost` as it starts. */
let spent = savedCost(resumed);

const print = (line: object) => process.stdout.write(`${JSON.stringify(line)}\n`);
const pending = new Map<string, (response: unknown) => void>();
let hooks: Record<string, { hookCallbackIds: string[] }[]> = {};
let asked = 0;
let prompted = 0;

/** Sends a control request and waits for the SDK's answer. */
const ask = (request: object) => {
  const id = `standin-${++asked}`;
  print({ type: 'control_request', request_id: id, request });
  return new Promise((resolve) => pending.set(id, resolve)) satisfies Promise<unknown>;
};

/** Whether the turn in flight was interrupted, set by the SDK's `interrupt` control request and read by the turn. */
let interrupted = false;

/** Waits until `file` appears in the stand-in's folder, and takes it so the next turn waits for its own; nothing once interrupted. */
const appears = async (file: string) => {
  for (;;) {
    if (interrupted) return;
    if (fs.existsSync(path.join(dir, file))) {
      fs.rmSync(path.join(dir, file), { force: true });
      return;
    }
    await new Promise((r) => setTimeout(r, 50));
  }
};

/** Asks each hook of `event` for the call `id` of `tool`, in turn, `more` added to the input each is given. */
const hooked = async (event: string, tool: string, id: string, more: object = {}) => {
  for (const matcher of hooks[event] ?? [])
    for (const callback of matcher.hookCallbackIds) {
      note('asked.jsonl', event);
      note('answers.jsonl', {
        event,
        answer: await ask({
          subtype: 'hook_callback',
          callback_id: callback,
          tool_use_id: id,
          input: { hook_event_name: event, tool_name: tool, ...more },
        }),
      });
    }
};

/**
 * One `api_request` log posted to the collector its own environment names, as Claude Code exports from the environment it was
 * started in: the resource attributes of `OTEL_RESOURCE_ATTRIBUTES` and the trace of `TRACEPARENT`, read off that environment and
 * nothing else. Nothing where it names no collector.
 */
const postLog = async () => {
  const endpoint = process.env.OTEL_EXPORTER_OTLP_ENDPOINT;
  if (!endpoint) return;
  const attributes = (process.env.OTEL_RESOURCE_ATTRIBUTES ?? '')
    .split(',')
    .filter(Boolean)
    .map((pair) => {
      const at = pair.indexOf('=');
      return { key: pair.slice(0, at), value: { stringValue: decodeURIComponent(pair.slice(at + 1)) } };
    });
  const traceId = (process.env.TRACEPARENT ?? '').split('-')[1] ?? '';
  await fetch(`${endpoint}/v1/logs`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      resourceLogs: [{ resource: { attributes }, scopeLogs: [{ logRecords: [{ body: { stringValue: 'api_request' }, traceId }] }] }],
    }),
  });
};

/**
 * Waits until the turn in flight is interrupted, or until `held` settles, whichever comes first: a call held at its hooks when an
 * interrupt comes is left unanswered, as Claude Code leaves it, and the turn ends all the same with a result of its own.
 */
const cutOff = async (held: Promise<unknown>) => {
  let over = false;
  void held.then(() => {
    over = true;
  });
  for (;;) {
    if (interrupted || over) return;
    await new Promise((r) => setTimeout(r, 50));
  }
};

/** The uuids of the user messages the turn in flight consumed: the one it took, and any it folded in as it ended. */
let mine: string[] = [];

/**
 * One turn's work, once a user message came. An interrupted turn's result carries `errors`: the SDK reads them off a result whose
 * subtype is not `success`, and throws as it reads the stream without them.
 */
const work = async () => {
  print({ type: 'system', subtype: 'init', session_id: sessionId, cwd: process.cwd(), tools: [], model: 'stand-in', ...(mode ? { permissionMode: mode } : {}) });
  spent += plan.cost ?? 0.01;
  if (plan.deny) print({ type: 'system', subtype: 'permission_denied', tool_name: plan.deny, tool_use_id: 'denied-1', session_id: sessionId });
  if (plan.ask) {
    const request = { subtype: 'can_use_tool', tool_name: plan.ask, input: plan.askInput ?? {}, ...plan.askOptions, tool_use_id: `asked-${++prompted}` };
    await cutOff(ask(request).then((answer) => note('answers.jsonl', { event: 'can_use_tool', answer })));
  }
  if (plan.call && !interrupted) {
    print({ type: 'assistant', session_id: sessionId, message: { role: 'assistant', content: [{ type: 'tool_use', id: 'call-1', name: plan.call, input: {} }] } });
    await cutOff(hooked('PreToolUse', plan.call, 'call-1', plan.callInput === undefined ? {} : { tool_input: plan.callInput }));
  }
  if (plan.nested) {
    await appears('nest');
    await hooked('PreToolUse', plan.nested, 'call-2', plan.fromSubAgent ? { agent_id: 'stand-in-sub-agent' } : {});
  }
  if (plan.call && !interrupted) {
    await appears('release');
  }
  if (plan.call && !interrupted) {
    await hooked('PostToolUse', plan.call, 'call-1');
    print({ type: 'user', session_id: sessionId, message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'call-1', content: 'ok' }] } });
  }
  if (plan.next && !interrupted) {
    await appears('next');
    if (!interrupted) {
      print({ type: 'assistant', session_id: sessionId, message: { role: 'assistant', content: [{ type: 'tool_use', id: 'call-next', name: plan.next, input: {} }] } });
      await cutOff(hooked('PreToolUse', plan.next, 'call-next'));
    }
    if (!interrupted) await appears('release-next');
    if (!interrupted) {
      await hooked('PostToolUse', plan.next, 'call-next');
      print({ type: 'user', session_id: sessionId, message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'call-next', content: 'ok' }] } });
    }
  }
  for (let n = 0; n < (plan.mcp?.calls ?? 0); n++) {
    await appears('mcp-call');
    await mcpCalled();
  }
  if (plan.stream && argv.includes('--include-partial-messages')) await streamed();
  if (plan.transcript) wrote();
  if (plan.hold) await appears('end');
  if (process.env.STANDIN_POST_LOG) await postLog();
  const cut = interrupted;
  interrupted = false;
  if (plan.fold) mine = [...mine, ...queued.splice(0).map((q) => q.uuid)];
  print({
    type: 'result',
    user_message_uuids: mine,
    subtype: cut ? 'error_during_execution' : 'success',
    is_error: cut,
    ...(cut ? { errors: ['Interrupted by user'] } : {}),
    session_id: sessionId,
    num_turns: 1,
    total_cost_usd: spent,
    usage: { input_tokens: 1, cache_creation_input_tokens: 0, cache_read_input_tokens: 0, output_tokens: 1 },
    ...(plan.output !== undefined ? { structured_output: plan.output } : {}),
  });
};

/** The JSON `helper` printed for `name`, run as Claude Code runs it: in a shell, in the cwd, killed at 10 s; `{}` on failure. */
const helped = (helper: string, name: string, url: string) =>
  new Promise<Record<string, string>>((resolve) => {
    const child = spawn('sh', ['-c', helper], {
      cwd: process.cwd(),
      env: { ...process.env, CLAUDE_CODE_MCP_SERVER_NAME: name, CLAUDE_CODE_MCP_SERVER_URL: url },
      stdio: ['ignore', 'pipe', 'inherit'],
    });
    let out = '';
    child.stdout.on('data', (d) => (out += String(d)));
    const timer = setTimeout(() => child.kill('SIGKILL'), 10_000);
    child.on('close', () => {
      clearTimeout(timer);
      try {
        resolve(JSON.parse(out) as Record<string, string>);
      } catch {
        resolve({});
      }
    });
  });

/** The servers the `initialize` request carried, by name. */
let served: Record<string, { url?: string; headers?: Record<string, string>; headersHelper?: string }> = {};

/** The headers each remote server was last connected with, by name: the helper runs at a connection, not at each call. */
const connected = new Map<string, Record<string, string>>();

/** One call to every remote server of the `initialize` request, as Claude Code makes it, and each answer's status noted in `mcp.jsonl`. */
const mcpCalled = async () => {
  for (const [name, server] of Object.entries(served)) {
    const url = server.url;
    if (url === undefined) continue;
    const connect = async () => {
      const dynamic = server.headersHelper === undefined ? {} : await helped(server.headersHelper, name, url);
      connected.set(name, { ...server.headers, ...dynamic });
    };
    const post = async () => (await fetch(url, { method: 'POST', headers: connected.get(name), body: '{}' })).status;
    if (!connected.has(name)) await connect();
    let status = await post();
    note('mcp.jsonl', { name, status });
    if (status === 401 || status === 403) {
      await connect();
      status = await post();
      note('mcp.jsonl', { name, status, retried: true });
    }
  }
};

/** The two pieces of text the stand-in writes, and the whole its transcript keeps. */
const SAID = ['Half ', 'a thought'];

/** One `stream_event` line, as `claude -p --include-partial-messages` prints it. */
const streamEvent = (event: object) =>
  print({ type: 'stream_event', uuid: `stream-${sessionId}`, session_id: sessionId, parent_tool_use_id: null, event });

/**
 * The text written as it is written: a message begun, a block opened, the first piece, then — unless the turn was interrupted while
 * it waited for `more` — the second piece and the block written whole.
 */
const streamed = async () => {
  streamEvent({ type: 'message_start', message: { id: `msg_${sessionId}` } });
  streamEvent({ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } });
  streamEvent({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: SAID[0] } });
  await appears('more');
  if (interrupted) return;
  streamEvent({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: SAID[1] } });
  streamEvent({ type: 'content_block_stop', index: 0 });
};

/** What it said, written as a line of Claude Code's own transcript, where a follow and `transcript` read it. */
const wrote = () => {
  const at = path.join(process.env.CLAUDE_CONFIG_DIR ?? '', 'projects', 'stand-in');
  fs.mkdirSync(at, { recursive: true });
  fs.appendFileSync(
    path.join(at, `${sessionId}.jsonl`),
    `${JSON.stringify({
      type: 'assistant',
      uuid: `said-${sessionId}-${Date.now()}`,
      timestamp: new Date().toISOString(),
      message: { id: `msg_${sessionId}`, role: 'assistant', content: [{ type: 'text', text: SAID.join('') }] },
    })}\n`,
  );
};

/** The bridge's facts a `remote_control` request is answered with, and the `bridge_state` messages it drives onto the stream. */
const bridged = (request: { enabled?: unknown; reattach_session_id?: unknown }) => {
  const kept = typeof request.reattach_session_id === 'string' ? request.reattach_session_id : undefined;
  const id = kept ?? `cse_${sessionId}`;
  setTimeout(() => {
    print({ type: 'system', subtype: 'bridge_state', session_id: sessionId, state: 'ready' });
    print({ type: 'system', subtype: 'bridge_state', session_id: sessionId, state: 'connected' });
  }, 10);
  return ({
    session_url: `https://claude.ai/s/${id}`,
    connect_url: `https://claude.ai/connect/${id}`,
    environment_id: 'env-stand-in',
    bridge_epoch: 1,
    bridge_session_id: id,
  }) satisfies object;
};

/** The answer to a control request the SDK sent, by its subtype: what the stand-in says back as its `response`. */
const answered = (request: { subtype?: string; hooks?: typeof hooks; mcpServers?: unknown } & Record<string, unknown>) => {
  note('taken.jsonl', { subtype: request.subtype ?? null, ...request });
  if (request.subtype === 'initialize') {
    hooks = request.hooks ?? {};
    note('initialize.jsonl', request);
    served = (request.mcpServers ?? {}) as typeof served;
  }
  if (request.subtype === 'interrupt') {
    interrupted = true;
    return ({ still_queued: [] }) satisfies object;
  }
  if (request.subtype !== 'initialize' && process.env.STANDIN_NO_BRIDGE !== '1') return bridged(request as Parameters<typeof bridged>[0]) satisfies object;
  if (request.subtype === 'initialize') return ({ mcp_servers_applied: true, settings_applied: request.settings === undefined ? undefined : true }) satisfies object;
  return ({}) satisfies object;
};

let working = false;
let everStarted = false;
const queued: { text: string; uuid: string }[] = [];

/**
 * Works the next queued user message, one turn at a time, so a second message waits for the turn in flight. A plan whose session is
 * one turn (`turns` other than `many`) works its first message and no other, as a job does.
 */
const next = () => {
  if (working || queued.length === 0 || (everStarted && plan.turns !== 'many')) return;
  mine = [queued.shift()!.uuid];
  working = true;
  everStarted = true;
  void work().then(() => {
    working = false;
    next();
  });
};

/**
 * The usage of the recorded answer `STANDIN_USAGE` names, as Claude Code answers a `get_usage` control request, under the request's
 * own id and after the wait `STANDIN_USAGE_MS` asks for (none by default): a wait longer than the asker's own makes a stand-in that
 * is started and never answers, which the asker must still let go of.
 */
const usageAnswer = async (id: string | undefined) => {
  const waitMs = Number(process.env.STANDIN_USAGE_MS ?? 0);
  if (waitMs > 0) await new Promise((r) => setTimeout(r, waitMs));
  const recorded = JSON.parse(fs.readFileSync(process.env.STANDIN_USAGE!, 'utf8')) as { response: { response: object } };
  print({ type: 'control_response', response: { subtype: 'success', request_id: id, response: recorded.response.response } });
};

readline.createInterface({ input: process.stdin }).on('line', (text) => {
  const line = JSON.parse(text) as { type: string; uuid?: string; request_id?: string; request?: { subtype: string; hooks?: typeof hooks }; response?: { request_id: string; response?: unknown }; message?: { content: unknown } };
  if (line.type === 'control_request' && line.request?.subtype === 'get_usage') void usageAnswer(line.request_id);
  else if (line.type === 'control_request')
    print({ type: 'control_response', response: { subtype: 'success', request_id: line.request_id, response: answered(line.request ?? {}) } });
  else if (line.type === 'control_response') pending.get(line.response!.request_id)?.(line.response!.response);
  else if (line.type === 'user') {
    note('said.jsonl', line.message?.content);
    queued.push({ text: String(line.message?.content ?? ''), uuid: String(line.uuid ?? '') });
    next();
  }
}).on('close', () => void ended());

/**
 * Ends this process cleanly, its running total saved where a resume reads it: at once, or once the turn an interrupt cut has printed
 * its result. A turn in flight that no interrupt cut is not waited for, as a job's stdin ends at its result.
 */
const ended = async () => {
  for (;;) {
    if (!working || !interrupted) break;
    await new Promise((r) => setTimeout(r, 20));
  }
  if (everStarted) fs.appendFileSync(COST_STATE, `${JSON.stringify({ type: 'cost-state', sessionId, totalCostUSD: spent })}\n`);
  process.exit(0);
};
