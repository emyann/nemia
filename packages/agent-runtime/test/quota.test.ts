/**
 * A harness's quota through the runtime: the usage the Agent SDK answers read (`quotaOfUsage`), how a refusal of it reads
 * (`quotaOfRefusal`), the options an ask opens its query with (`usageOptions`), the ask itself (`claudeQuota`), here over a stand-in for
 * the SDK's call, and the engine's `quota` verb, which answers for a harness that has one and refuses in words for one that has none.
 */
import { beforeAll, describe, test } from 'vitest';
import { teardowns } from 'test-kit/checkpoints';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect, Exit, Tracer } from 'effect';
import {
  claudeHeardFile,
  claudeQuota,
  EXECUTABLE_VARIABLE,
  heardOf,
  keepHeard,
  readHeard,
  type OpenUsage,
  quotaExecutable,
  quotaOfRefusal,
  quotaOfUsage,
  usageEnv,
  usageOptions,
} from '../src/harness/claude/index.ts';
import { claudeExecutableOf } from '../src/harness/mcp-sign-in.ts';
import { Engine, type EngineShape } from '../src/index.ts';
import { machineTempDir, scratch } from 'test-kit/scratch';
import { asyncOps, type AsyncRunner } from './promise-runner.ts';
import { builtEngine } from './engine.ts';
import { story } from 'test-kit/checkpoints';

/** Claude Code 2.1.278's answers to `get_usage`, recorded by hand (`fixtures/get-usage-*.json`): the control response it printed. */
const recorded = (name: 'plan' | 'no-plan' | 'unsupported' | 'unanswered') =>
  (
    JSON.parse(
      fs.readFileSync(path.join(import.meta.dirname, 'fixtures', `get-usage-${name === 'plan' ? '' : `${name}-`}2.1.278.json`), 'utf8'),
    ) as { response: { response?: unknown; error?: string } }
  ).response;

/** The usage of a recorded answer, as the SDK resolves it and `quotaOfUsage` is handed it. */
const usageOf = (name: 'plan' | 'no-plan' | 'unanswered') => recorded(name).response;

/**
 * An error the SDK throws, as it carries how it went: the class it names it, and a child's exit code or the signal that ended it
 * where it read one.
 */
const thrown = (message: string, more: { errorClass?: string; exitCode?: number; signal?: string } = {}) =>
  Object.assign(new Error(message), more);

/** A stand-in for the SDK's usage call: what `answer` says, what it was asked, and that the ask closed its query. */
const standIn = (answer: () => Promise<unknown>) => {
  const seen = { asks: 0, closes: 0, command: undefined as string | undefined, skipBehaviors: undefined as boolean | undefined };
  const ask: OpenUsage = (command) => {
    seen.command = command;
    return {
      usage: (opts) => {
        seen.asks += 1;
        seen.skipBehaviors = opts.skipBehaviors;
        return answer();
      },
      close: async () => {
        seen.closes += 1;
      },
    };
  };
  return { ask, seen };
};

/** A harness in Promises, which reports no quota. */
const fake: AsyncRunner = {
  spawn: async () => {},
  observe: async () => new Map(),
  stop: async () => {},
  logs: async () => '',
};

/** The engine over a `claude` whose quota is asked through `ask`, and `fake`, which reports none. */
const engineOver = (ask: OpenUsage) =>
  builtEngine(
    Engine.layer({
      root: scratch('ae-quota-'),
      harnesses: { claude: { ...asyncOps(fake), quota: claudeQuota({ ask }) }, fake: asyncOps(fake) },
    }),
  );

const PLAN = {
  kind: 'windows',
  limits: [
    { key: 'five_hour', usedPercentage: 3, resetsAt: '2026-09-19T15:10:00.048Z' },
    { key: 'seven_day', usedPercentage: 50, resetsAt: '2026-09-23T11:00:00.048Z' },
    { key: 'extra_usage', usedPercentage: 0, resetsAt: null },
    { key: 'nimbus_quill', usedPercentage: 0, resetsAt: null },
  ],
  subscription: 'max',
};

/** What the SDK says of a process that exited, and of one that was killed: its own words, with the child's stderr tail after them. */
const EXITED_WORDS = 'Claude Code process exited with code 3. stderr: claude: the harness was told to fail';
const KILLED_WORDS = 'Claude Code process terminated by signal SIGKILL. stderr: out of memory';

describe("quotaOfUsage and quotaOfRefusal: what an answer and a refusal read as — Claude Code 2.1.278's recorded answers, a shape this code does not read, and how the SDK named a refusal", () => {
  test("Claude Code 2.1.278's recorded answers read as what they were: the plan's limits, no plan, nothing from the usage service", () => {
    assert.deepEqual(quotaOfUsage(usageOf('plan')), PLAN);
    assert.deepEqual(quotaOfUsage(usageOf('no-plan')), { kind: 'no-plan', program: null });
    assert.deepEqual(quotaOfUsage(usageOf('unanswered')), { kind: 'unanswered', subscription: 'max' });
  });
  test("no plan limits, asked of a Claude Code signed in by a token of `claude setup-token`, is the token's: it cannot read the plan, which is not no plan", () => {
    const token = { CLAUDE_CODE_OAUTH_TOKEN: 'sk-ant-oat-test' };
    assert.deepEqual(
      quotaOfUsage(usageOf('no-plan'), token, '/opt/claude'),
      { kind: 'token', program: '/opt/claude', heard: null },
      'naming the Claude Code asked, to sign in otherwise, and no session heard of the plan',
    );
    assert.deepEqual(
      quotaOfUsage(usageOf('no-plan'), { CLAUDE_CODE_OAUTH_TOKEN: '' }),
      { kind: 'no-plan', program: null },
      'an empty variable signs in nothing',
    );
    assert.deepEqual(quotaOfUsage(usageOf('plan'), token), PLAN, 'a token whose Claude Code reads the plan reads as the plan');
  });
  test('REFUSED: an answer in a shape this code does not read is unknown, and says what it found; a limit with no number is left out', () => {
    assert.deepEqual(quotaOfUsage('nope'), { kind: 'unknown', what: 'its response is not an object' });
    assert.deepEqual(quotaOfUsage({}), { kind: 'unknown', what: 'it has no rate_limits_available' });
    assert.deepEqual(quotaOfUsage({ rate_limits_available: true, rate_limits: [] }), {
      kind: 'unknown',
      what: 'its rate_limits are not an object',
    });
    const limits = { five_hour: { utilization: null }, seven_day: { utilization: Infinity }, day: { utilization: 7, resets_at: 'soon' } };
    assert.deepEqual(quotaOfUsage({ rate_limits_available: true, rate_limits: limits }), {
      kind: 'windows',
      limits: [{ key: 'day', usedPercentage: 7, resetsAt: null }],
      subscription: null,
    });
  });
  test('a limit reads its one-decimal utilization_precise where it is finite, and its whole-number utilization where it is missing or not finite', () => {
    const limits = {
      five_hour: { utilization: 38, utilization_precise: 38.4, resets_at: '2026-09-19T12:00:00.048163+00:00' },
      seven_day: { utilization: 86, utilization_precise: null },
      seven_day_opus: { utilization: 7 },
      seven_day_sonnet: { utilization: 2, utilization_precise: Number.NaN },
      day: { utilization: 5, utilization_precise: Infinity },
      week: { utilization: 3, utilization_precise: '3.4' },
    };
    assert.deepEqual(quotaOfUsage({ rate_limits_available: true, rate_limits: limits }), {
      kind: 'windows',
      limits: [
        { key: 'five_hour', usedPercentage: 38.4, resetsAt: '2026-09-19T12:00:00.048Z' },
        { key: 'seven_day', usedPercentage: 86, resetsAt: null },
        { key: 'seven_day_opus', usedPercentage: 7, resetsAt: null },
        { key: 'seven_day_sonnet', usedPercentage: 2, resetsAt: null },
        { key: 'day', usedPercentage: 5, resetsAt: null },
        { key: 'week', usedPercentage: 3, resetsAt: null },
      ],
      subscription: null,
    });
  });
  test('REFUSED: a refusal reads by what the SDK named it: the question refused, no Claude Code to ask, or how the process went', () => {
    const refused = recorded('unsupported').error!;
    const asked = quotaOfRefusal(thrown(refused, { errorClass: 'control_request_failed' }));
    assert.equal(asked.kind, 'unknown');
    assert.ok('what' in asked && asked.what.startsWith('it refused the request (Unsupported control request subtype'), 'the SDK named it');
    assert.deepEqual(quotaOfRefusal(thrown('Claude Code executable not found at /nope.', { errorClass: 'executable_not_found' })), {
      kind: 'missing',
    });
    const exitedWith = thrown(EXITED_WORDS, {
      errorClass: 'process_exited_nonzero',
      exitCode: 3,
    });
    assert.deepEqual(quotaOfRefusal(exitedWith), {
      kind: 'failed',
      code: 3,
      signal: null,
      said: 'claude: the harness was told to fail',
      program: null,
    });
    const killedBy = thrown(KILLED_WORDS, {
      errorClass: 'process_killed_by_signal',
      signal: 'SIGKILL',
    });
    assert.deepEqual(quotaOfRefusal(killedBy), { kind: 'failed', code: null, signal: 'SIGKILL', said: 'out of memory', program: null });
    assert.deepEqual(quotaOfRefusal('nope', '/opt/claude'), {
      kind: 'failed',
      code: null,
      signal: null,
      said: 'nope',
      program: '/opt/claude',
    });
  });
});

test("REFUSED: an ask's query is opened for the question alone: in the temporary directory, without the user's settings, writing no session", () => {
  const session = { CLAUDECODE: '1', CLAUDE_PID: '1', CLAUDE_CODE_SESSION_ID: 's', AI_AGENT: 'claude-code' };
  const signIn = { CLAUDE_CONFIG_DIR: scratch('ae-quota-config-'), CLAUDE_CODE_OAUTH_TOKEN: 'sk-ant-oat-test' };
  const telemetry = { OTEL_EXPORTER_OTLP_ENDPOINT: 'http://127.0.0.1:9/the-engine-own', CLAUDE_CODE_ENABLE_TELEMETRY: '1' };
  assert.deepEqual(usageEnv({ ...session, ...signIn }), signIn, "usageEnv drops a session's keys and keeps how it signs in");
  const before = { ...process.env };
  Object.assign(process.env, session, signIn, telemetry);
  let given: ReturnType<typeof usageOptions>;
  try {
    given = usageOptions();
  } finally {
    for (const key of Object.keys({ ...session, ...signIn, ...telemetry })) {
      if (before[key] === undefined) delete process.env[key];
      else process.env[key] = before[key];
    }
  }
  const env = given.env;
  assert.deepEqual(
    [env.CLAUDECODE, env.CLAUDE_PID, env.OTEL_EXPORTER_OTLP_ENDPOINT, env.CLAUDE_CODE_ENABLE_TELEMETRY],
    [undefined, undefined, undefined, undefined],
    "the ask's claude inherits none of a session's keys, and none of the engine's telemetry, so it exports nothing as the engine's process",
  );
  assert.deepEqual(
    [env.CLAUDE_CONFIG_DIR, env.CLAUDE_CODE_OAUTH_TOKEN],
    [signIn.CLAUDE_CONFIG_DIR, signIn.CLAUDE_CODE_OAUTH_TOKEN],
    'and signs in as this process does',
  );
  assert.equal(given.cwd, machineTempDir(), 'an ask runs its claude in the temp directory');
  assert.deepEqual(
    [given.persistSession, given.strictMcpConfig, given.settingSources],
    [false, true, []],
    "no session written, no MCP server but one named here, none of the user's settings",
  );
  assert.equal(
    Object.hasOwn(given, 'pathToClaudeCodeExecutable'),
    false,
    'with no Claude Code named the option is left off, so the SDK drives its own, as a job does — not a `claude` on PATH',
  );
  assert.equal(usageOptions('/bin/claude').pathToClaudeCodeExecutable, '/bin/claude', 'the Claude Code named is the one asked');
});

describe("the Claude Code an ask drives is the one the sessions run: the engine's where it names one, else the one a job inherits, else the SDK's own — never resolved on PATH", () => {
  const PATH = scratch('ae-quota-path-');
  const rows: Array<[string, string | undefined, NodeJS.ProcessEnv, string | undefined]> = [
    [
      "the engine's `claudeExecutable`, over the one the environment names",
      '/engine/claude',
      { [EXECUTABLE_VARIABLE]: '/env/claude', PATH },
      '/engine/claude',
    ],
    [
      'the one the environment names, which every job inherits, where the engine names none',
      undefined,
      { [EXECUTABLE_VARIABLE]: '/env/claude', PATH },
      '/env/claude',
    ],
    ["the SDK's own where neither names one, whatever `claude` PATH holds", undefined, { PATH }, undefined],
    ["the SDK's own where the variable is empty, as a job reads it", undefined, { [EXECUTABLE_VARIABLE]: '', PATH }, undefined],
  ];
  for (const [name, named, env, asked] of rows)
    test(name, async () => {
      assert.equal(quotaExecutable(named, env), asked);
      const stand = standIn(async () => usageOf('plan'));
      assert.deepEqual(await Effect.runPromise(claudeQuota({ ...(named ? { command: named } : {}), env, ask: stand.ask })), PLAN);
      assert.equal(stand.seen.command, asked, 'the ask was opened over that Claude Code');
      assert.equal(usageOptions(asked, env).pathToClaudeCodeExecutable, asked, "and the SDK's query is given it, or nothing");
    });
  test("the one in the engine's `harnessBin` where neither names one, before the SDK's own; the one named over it", async () => {
    const harnessBin = scratch('ae-quota-harness-bin-');
    const inBin = path.join(harnessBin, 'claude');
    fs.writeFileSync(inBin, '#!/bin/sh\n', { mode: 0o755 });
    const found = standIn(async () => usageOf('plan'));
    assert.deepEqual(await Effect.runPromise(claudeQuota({ env: { PATH }, ask: found.ask, harnessBin })), PLAN);
    assert.equal(found.seen.command, inBin);
    const named = standIn(async () => usageOf('plan'));
    await Effect.runPromise(claudeQuota({ command: '/engine/claude', env: { PATH }, ask: named.ask, harnessBin }));
    assert.equal(named.seen.command, '/engine/claude');
  });
});

/**
 * The `rate_limit_info` of a `rate_limit_event`, as a session signed in by a token received it with a model turn, measured on a server
 * (`docs/harness.md`, *The plan's utilization a session hears*): `unifiedWindows` is in no SDK type.
 */
const HEARD_INFO = {
  status: 'allowed',
  resetsAt: 1794999600,
  rateLimitType: 'seven_day',
  overageStatus: 'rejected',
  overageDisabledReason: 'org_level_disabled',
  isUsingOverage: false,
  unifiedWindows: { seven_day: { utilization: 0.4, resetsAt: 1794999600, status: 'allowed' } },
};

const HEARD_AT = Date.parse('2026-11-12T09:00:00.000Z');

describe("what a session heard of the plan: the newest rate_limit_event, decoded, kept in one file of the store, and carried by a token's quota", () => {
  const SEVEN_DAY = { key: 'seven_day', usedPercentage: 40, resetsAt: new Date(1794999600 * 1000).toISOString(), status: 'allowed' };
  test('the measured event reads as its window: its use in percent, its reset, its status, and when it was received', () => {
    assert.deepEqual(heardOf(HEARD_INFO, HEARD_AT), { at: '2026-11-12T09:00:00.000Z', limits: [SEVEN_DAY] });
  });
  test('REFUSED: an event that names no window, or whose window does not decode, is unread, never 0%', () => {
    assert.equal(heardOf({ status: 'allowed', rateLimitType: 'seven_day' }, HEARD_AT), null, 'no unifiedWindows');
    assert.equal(heardOf({ ...HEARD_INFO, unifiedWindows: { seven_day: { utilization: 'high', status: 'allowed' } } }, HEARD_AT), null);
    assert.equal(heardOf({ ...HEARD_INFO, unifiedWindows: { seven_day: { utilization: 0.4, status: 'blocked' } } }, HEARD_AT), null);
  });
  test('the store keeps the newest event of any session, one file for all; an older one received later in turn order is not kept', () => {
    const file = claudeHeardFile(scratch('ae-heard-'));
    assert.equal(readHeard(file), null, 'none heard yet');
    keepHeard(file, HEARD_INFO, HEARD_AT);
    const newer = { ...HEARD_INFO, unifiedWindows: { seven_day: { utilization: 0.41, resetsAt: 1794999600, status: 'allowed' } } };
    keepHeard(file, newer, HEARD_AT + 60_000);
    keepHeard(file, HEARD_INFO, HEARD_AT + 30_000);
    assert.deepEqual(
      readHeard(file)?.limits.map((l) => l.usedPercentage),
      [41],
    );
    assert.equal(readHeard(file)?.at, new Date(HEARD_AT + 60_000).toISOString());
    keepHeard(file, { status: 'allowed' }, HEARD_AT + 90_000);
    assert.equal(readHeard(file)?.at, new Date(HEARD_AT + 60_000).toISOString(), 'an event with no window leaves the reading as it was');
    fs.writeFileSync(file, JSON.stringify({ at: 'soon', limits: [] }));
    assert.equal(readHeard(file), null, 'REFUSED: a file that does not decode is unread');
  });
  test("a token's ask carries what the store's sessions heard, and null while none has", async () => {
    const file = claudeHeardFile(scratch('ae-heard-'));
    const env = { CLAUDE_CODE_OAUTH_TOKEN: 'sk-ant-oat-test' };
    const ask = () =>
      Effect.runPromise(claudeQuota({ command: '/opt/claude', env, heardFile: file, ask: standIn(async () => usageOf('no-plan')).ask }));
    assert.deepEqual(await ask(), { kind: 'token', program: '/opt/claude', heard: null });
    keepHeard(file, HEARD_INFO, HEARD_AT);
    assert.deepEqual(await ask(), {
      kind: 'token',
      program: '/opt/claude',
      heard: { at: '2026-11-12T09:00:00.000Z', limits: [SEVEN_DAY] },
    });
    const plan = await Effect.runPromise(claudeQuota({ env, heardFile: file, ask: standIn(async () => usageOf('plan')).ask }));
    assert.deepEqual(plan, PLAN, 'where get_usage answers with limits, they stay the source');
  });
});

describe('REFUSED: an ask whose query cannot be opened — the SDK throwing in words, with no errorClass, as it does when its platform package is not installed — answers, never dies: with no Claude Code named, the SDK found none of its own, `missing`; with one named, a refusal in its words', () => {
  const throwing: OpenUsage = () => {
    throw new Error('Native CLI binary for linux-x64 not found. Reinstall @anthropic-ai/claude-agent-sdk without --omit=optional.');
  };
  test("none named and none inherited: the SDK's own is not installed, so there is no Claude Code to ask", async () => {
    assert.deepEqual(await Effect.runPromise(claudeQuota({ env: {}, ask: throwing })), { kind: 'missing' });
  });
  test('one named: the throw is read as any refusal, with what it said', async () => {
    const asked = await Effect.runPromise(claudeQuota({ command: '/bin/claude', env: {}, ask: throwing }));
    assert.deepEqual([asked.kind, asked.kind === 'failed' && asked.program], ['failed', '/bin/claude'], 'naming the Claude Code asked');
  });
});

test('REFUSED: an ask that threw, timed out or was interrupted closes its query all the same', async () => {
  const refused = standIn(() => Promise.reject(thrown('no claude', { errorClass: 'executable_not_found' })));
  assert.deepEqual(await Effect.runPromise(claudeQuota({ ask: refused.ask })), { kind: 'missing' });
  assert.deepEqual([refused.seen.asks, refused.seen.closes], [1, 1], 'a refusal closes its query');

  const silent = standIn(() => new Promise<unknown>(() => {}));
  assert.deepEqual(
    await Effect.runPromise(claudeQuota({ timeoutMs: 20, env: {}, ask: silent.ask })),
    { kind: 'timeout', ms: 20, program: claudeExecutableOf(undefined) ?? null },
    "with none named, the Claude Code it names to run by hand is the SDK's own bundled CLI — on an install, the release's — never a `claude` on PATH",
  );
  assert.match(claudeExecutableOf(undefined) ?? '', /claude-agent-sdk-[^/]+\/claude(\.exe)?$/, "this checkout's SDK bundles one");
  assert.deepEqual([silent.seen.asks, silent.seen.closes], [1, 1], 'an ask that timed out closed its query by the time it resolved');

  const held = standIn(() => new Promise<unknown>(() => {}));
  const stop = new AbortController();
  const exit = Effect.runPromiseExit(claudeQuota({ ask: held.ask }), { signal: stop.signal });
  stop.abort();
  assert.ok(Exit.hasInterrupts(await exit), 'the ask was interrupted, not answered');
  assert.deepEqual(held.seen.closes, 1, 'an interrupted ask closed its query before the interruption returned');
});

describe("the engine's quota: asked of its default harness or the one named, the same either way, one span with its harness; refused for a harness that has none, one it has not, or other arguments, asking nothing and tracing nothing", () => {
  let stand!: { ask: OpenUsage; seen: { asks: number; closes: number; command: string | undefined; skipBehaviors: boolean | undefined } };
  let engine!: EngineShape;
  let tracer!: Tracer.Tracer;
  beforeAll(() => {
    const t = teardowns();
    stand = standIn(async () => usageOf('plan'));
    engine = engineOver(stand.ask);
    tracer = Tracer.make({
      span(options) {
        const span = new Tracer.NativeSpan(options);
        spans.push(span);
        return span;
      },
    });
    return t.end;
  });
  const s = story(test);
  const spans: Tracer.NativeSpan[] = [];
  const traced = <A, E>(asked: Effect.Effect<A, E>) => Effect.runPromise(Effect.exit(asked).pipe(Effect.withTracer(tracer)));
  s.test(
    "an ask puts the question once, skipping the behaviours scan, and closes its query on the answer; the command it was given is the query's",
    async () => {
      const stand = standIn(async () => usageOf('plan'));
      assert.deepEqual(await Effect.runPromise(claudeQuota({ command: '/bin/claude', ask: stand.ask })), PLAN);
      assert.deepEqual(stand.seen, { asks: 1, closes: 1, command: '/bin/claude', skipBehaviors: true });
    },
  );
  s.test(
    'REFUSED: a quota asked of a harness that has none, of one the engine has not, or with other arguments — and no refused quota asked anything',
    async () => {
      const untyped = <F>(f: F) => f as (...args: unknown[]) => EngineShape['quota'] extends (...a: never[]) => infer R ? R : never;
      const cases: Array<[() => ReturnType<EngineShape['quota']>, string]> = [
        [() => engine.quota('fake'), 'the `fake` harness reports no quota. Ask one that does: claude.'],
        [() => engine.quota('nope'), '`nope` is not a harness this engine has. Its harnesses are: claude, fake.'],
        [() => untyped(engine.quota)(42), "takes one harness's name, or nothing for the default harness (`claude`); it was handed 42."],
        [
          () => untyped(engine.quota)('claude', 'fake'),
          'takes one harness\'s name, or nothing for the default harness (`claude`); it was handed "claude", "fake".',
        ],
      ];
      for (const [asked, words] of cases) {
        const refused = await Effect.runPromise(Effect.flip(asked()));
        assert.deepEqual([refused._tag, refused.message], ['QuotaRefused', words]);
      }
      assert.equal(stand.seen.asks, 0, 'no refused quota asked anything');
    },
  );
  s.test('a quota refused for a harness that reports none makes no span, and no error on a trace', async () => {
    assert.equal(Exit.isFailure(await traced(engine.quota('fake'))), true, 'still refused');
    assert.deepEqual(
      spans.map((x) => x.name),
      [],
      'a refusal asks nothing, and traces nothing',
    );
  });
  s.test('asked of its default harness, or the one named, it answers the same, an ask one span with its harness, ended well', async () => {
    assert.deepEqual(await Effect.runPromise(engine.quota()), PLAN);
    const named = await traced(engine.quota('claude'));
    assert.deepEqual(Exit.isSuccess(named) ? named.value : named, PLAN, 'the harness named answers its plan, as the default does');
    assert.deepEqual(
      spans.map((x) => [x.name, x.attributes.get('harness'), x.status._tag === 'Ended' && Exit.isSuccess(x.status.exit)]),
      [['Engine.quota', 'claude', true]],
      'the ask of a harness that reports a quota is one span, ended well',
    );
    assert.deepEqual(stand.seen.asks, 2, 'each asked once');
    const asking = engineOver(standIn(async () => usageOf('unanswered')).ask);
    assert.deepEqual(await Effect.runPromise(asking.quota('claude')), await Effect.runPromise(asking.quota()));
  });
});
