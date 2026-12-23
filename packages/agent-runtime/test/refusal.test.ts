/**
 * What `file` refuses, in the core and through the engine, in one set of words.
 *
 * The harness-agnostic refusals live under the core `file` (`refusalOf` in `src/core/engine/filing.ts`), so a caller of
 * `agent-runtime` cannot journal `deadlineSeconds: NaN`, which would stop its task on the first pass, and the `Engine`
 * service's `file` fails with the same `FileRefused`: one table, every row at both doors. The harness's own words are the
 * engine's, a second table at the engine door; the core `file` has no harnesses to ask. A third holds what each door takes, and how
 * it is carried on the record. Codex's arguments (`config.codex`) on a harness that is not Codex, and a long-lived task
 * on a harness that ends its session with its turn, are refused by the `Engine` service, which has harnesses to ask.
 */
import { beforeAll, describe, test } from 'vitest';
import assert from 'node:assert/strict';
import path from 'node:path';
import { Effect, Layer } from 'effect';
import { Journal } from '../src/core/engine/journal.ts';
import { Runner } from '../src/harness/seam.ts';
import { file, type Filing } from '../src/core/engine/filing.ts';
import {
  codex,
  type EngineOptions,
  type Event,
  type HarnessArgs,
  type HarnessSpec,
  type Sighting,
  type TaskSpec,
  type TaskView,
} from '../src/index.ts';
import { Engine } from '../src/index.ts';
import { refusalWords } from '../src/service/refusal.ts';
import { claudeRefuses } from '../src/harness/claude/vocabulary.ts';
import { claudeJob } from '../src/harness/claude/code.ts';
import { scratch } from 'test-kit/scratch';
import { asyncStore, asyncOps, type AsyncJournal, type AsyncRunner } from './promise-runner.ts';
import { builtEngine } from './engine.ts';
import { TaskId } from '../src/core/model.ts';

/** The core `file`, over a store and a harness that cost nothing. */
const coreDoor = () => {
  const layer = Layer.mergeAll(Journal.test(), Runner.test({ sessions: new Map<string, Sighting>(), spawned: [] }));
  const run = <A, E>(e: Effect.Effect<A, E, Journal | Runner>) => Effect.runPromise(e.pipe(Effect.provide(layer)));
  return { run, listed: () => run(Effect.flatMap(Journal, (j) => j.list)) };
};

/** A store in memory a test can read. */
const memoryStore = () => {
  const tasks = new Map<string, Event[]>();
  return {
    async append(taskId, event) {
      tasks.set(taskId, [...(tasks.get(taskId) ?? []), event]);
    },
    async read(taskId) {
      return [...(tasks.get(taskId) ?? [])];
    },
    async list() {
      return [...tasks.keys()].sort();
    },
    async feed() {
      return { entries: [], cursor: 0 };
    },
  } satisfies AsyncJournal;
};

/** The `Engine` service, at shipped defaults, over a store a test can read. */
const engineDoor = () => {
  const journal = memoryStore();
  return {
    engine: builtEngine(Engine.layer({ root: scratch('ae-refusal-root-'), journal: asyncStore(journal) })),
    listed: () => journal.list(),
  };
};

const ok: Filing = { brief: 'b', cwd: '/r' };

/**
 * Every harness-agnostic refusal: what is filed beside `ok`, and the sentence it is refused in. Values a type forbids are
 * cast, as a JSON caller would send them. Among them:
 *
 * - `maxAttempts` and `resume` are retired, at any value their defaults had: the runtime makes one attempt per start, and
 *   trying again is the caller's.
 * - `priority` is a whole number in int32, a Pod's priority: anything else is refused, on every harness, ahead of the harness's
 *   own words — `check` is a harness neither door has.
 * - `remoteControl` is Claude Code's own flag: refused as a harness argument or beside `config`, whatever it says, with a
 *   sentence naming where it goes.
 * - A harness argument goes under `config`, and nothing else goes there: one filed beside it (`model`, `permissionMode`,
 *   `worktree`, `budgetUsd`), by an untyped caller or a record an older caller wrote, would otherwise start its session
 *   without it, saying nothing; the refusal says where it goes.
 * - A `cwd` that is not absolute is refused on every harness, naming it resolved: the process that ticks would resolve it, and
 *   need not be the one that filed it, so no detached worker is launched into `repo/repo`.
 */
const REFUSALS: Array<Record<string, unknown>> = [
  { brief: '  ' },
  { cwd: '' },
  ...['claude', 'codex'].map((harness) => ({ cwd: 'repo', harness })),
  { cwd: './repo' },
  { cwd: '~/repo' },
  { maxAttempts: 1 },
  { maxAttempts: 2 },
  { resume: 'interrupted' },
  { resume: 'always' },
  { deadlineSeconds: Number.NaN },
  { deadlineSeconds: 0 },
  { deadlineSeconds: -5 },
  { deadlineSeconds: Infinity },
  { config: { model: '' } },
  { resumeFrom: '' },
  { config: { effort: '' } },
  { config: { tools: ['Read,Grep'] } },
  ...[[''], [' Read'], 'Read'].map((tools) => ({ config: { tools } })),
  { config: { disallowedTools: ['Bash npm run build'] } },
  ...[
    'SendMessage',
    [''],
    [' SendMessage'],
    [42],
    ['SendMessage,CronCreate'],
    ['Bash(npm run build'],
    ['Bash()'],
    ['(npm run build)'],
    ['-p'],
  ].map((disallowedTools) => ({ config: { disallowedTools } })),
  { config: { allowedTools: ['Write(**'] } },
  ...['Write(**)', [''], [' Write(**)'], [42], ['Write(**),Edit(**)'], ['Bash npm test'], ['Write()'], ['(**)'], ['-p']].map(
    (allowedTools) => ({ config: { allowedTools } }),
  ),
  { config: { mcp: [] } },
  { config: { mcp: null } },
  { config: { mcp: 'npx @playwright/mcp' } },
  { config: { mcp: { 'my server': { command: 'x' } } } },
  { config: { mcp: { web: 'npx server' } } },
  { config: { mcp: { web: {} } } },
  { config: { mcp: { web: { command: 'x', url: 'https://h/mcp' } } } },
  { config: { mcp: { web: { command: '' } } } },
  { config: { mcp: { web: { command: 'x', args: '-y server' } } } },
  { config: { mcp: { web: { command: 'x', env: { PORT: 3000 } } } } },
  { config: { mcp: { web: { command: 'x', cwd: '/r' } } } },
  { config: { mcp: { web: { command: 'x', type: 'http' } } } },
  { config: { mcp: { web: { url: 'https://h/mcp' } } } },
  { config: { mcp: { web: { type: 'ws', url: 'https://h/mcp' } } } },
  { config: { mcp: { web: { type: 'http', url: 7 } } } },
  { config: { mcp: { web: { type: 'http', url: 'https://h/mcp', env: {} } } } },
  { config: { mcp: { web: { type: 'http', url: 'https://h/mcp', headers: { Authorization: 1 } } } } },
  { config: { budgetUsd: 0 } },
  { config: { budgetUsd: -1 } },
  { config: { budgetUsd: Number.NaN } },
  { config: { budgetUsd: Infinity } },
  { config: { budgetUsd: '5' } },
  ...[0, -1, Number.NaN, Infinity, '5'].map((budgetUsd) => ({ harness: 'claude', config: { budgetUsd } })),
  ...['closed', 1, null].map((network) => ({ network })),
  { priority: 1.5 },
  { priority: 2 ** 31 },
  { priority: Number.NaN },
  { priority: '1' },
  { priority: null },
  ...['claude', 'codex', 'check'].flatMap((harness) =>
    [1.5, '1', 2 ** 31, -(2 ** 31) - 1, Number.NaN, null, Infinity].map((priority) => ({ harness, priority })),
  ),
  { config: { remoteControl: true } },
  { config: { remoteControl: 'true' } },
  { config: { remoteControl: false } },
  { remoteControl: true },
  ...[true, false, 'yes', 1].flatMap((background) => [{ config: { background } }, { background }]),
  { config: { contextTokens: 0 } },
  { config: { contextTokens: 150000.5 } },
  { config: { contextTokens: '200k' } },
  ...[-200000, Number.NaN, Infinity, '200000'].map((contextTokens) => ({ config: { contextTokens } })),
  { model: 'opus' },
  { permissionMode: 'dontAsk', config: { model: 'opus' } },
  { worktree: true },
  { budgetUsd: 5 },
  { config: 'opus' },
  { config: null },
  { config: { priority: 1 } },
  { config: { codex: 'x' } },
  { config: { codex: { trust: '/r' } } },
  { config: { codex: { trustFrom: 'repo' } } },
  ...['yes', 1, null].map((queued) => ({ queued })),
  ...[false, 'yes', 1].map((holdOpen) => ({ holdOpen })),
  { restartPolicy: 'Never' },
  { restartPolicy: true },
  { restartPolicy: 'always' },
  { restartPolicy: 'Always', holdOpen: true },
  { restartPolicy: 'Always', deadlineSeconds: 60 },
  { restartPolicy: 'Always', closeoutSchema: { type: 'object' } },
  { resources: '8Gi' },
  { resources: { claims: [] } },
  { resources: { requests: '1Gi' } },
  { resources: { requests: { cpu: '1' } } },
  { resources: { requests: { memory: '1 GB' } } },
  { resources: { limits: { memory: '0' } } },
  { resources: { limits: { memory: '2Gi' }, requests: { memory: '3Gi' } } },
  { resources: { limits: '8Gi' } },
  { resources: { limits: { cpu: '1' } } },
  { resources: { limits: { memory: '8 GB' } } },
  { resources: { limits: { memory: 8 } } },
  { resources: { limits: { memory: '1.5Gi' } } },
];

/** A row's name: what it files beside `ok`. */
const nameOf = (bad: object) =>
  Object.entries(bad)
    .map(([k, v]) => `${k}: ${typeof v === 'number' ? v : JSON.stringify(v)}`)
    .join(', ');

describe('file: every harness-agnostic refusal, in the core and through the engine at shipped defaults, in one sentence — FileRefused, and nothing journalled at either door', () => {
  let effect!: { run: <A, E>(e: Effect.Effect<A, E, Journal | Runner>) => Promise<A>; listed: () => Promise<TaskId[]> };
  let door!: { engine: import('../src/index.ts').EngineShape; listed: () => Promise<string[]> };
  beforeAll(() => {
    effect = coreDoor();
    door = engineDoor();
  });
  for (const bad of REFUSALS) {
    test(nameOf(bad), async () => {
      const spec = { ...ok, ...bad };
      const err = await effect.run(Effect.flip(file(spec)));
      assert.deepEqual([err._tag, err.reason], ['FileRefused', 'BadArgument']);
      assert.deepEqual(await effect.listed(), [], 'nothing was journalled, so no tick can spawn it');

      const refused = await Effect.runPromise(Effect.flip(door.engine.file(spec)));
      assert.deepEqual([refused._tag, refused.reason], [err._tag, err.reason], 'one function, one refusal');
      assert.equal(refused.message, err.message, 'one function, one sentence');
      assert.deepEqual(await door.listed(), []);
    });
  }
});

/** A harness in eight lines, whose sessions are a map. */
const fakeHarness = (sessions: Map<string, Sighting>) =>
  ({
    async spawn(r) {
      sessions.set(r.name, { sessionId: `s-${sessions.size + 1}`, state: 'working' });
    },
    async observe() {
      return new Map(sessions);
    },
    async stop() {},
    async logs() {
      return '';
    },
  }) satisfies AsyncRunner;

/** A command a test harness runs: nothing. */
const check: HarnessSpec = { name: 'check', can: [], command: () => ({ cmd: 'sh', args: ['-c', 'true'] }) };

/**
 * The engines the harness rows file through, each over a store in memory a row can read, built once per test: the doors a
 * caller of `agent-runtime` has. `shipped` is the three built-in harnesses; the rest bring their own.
 */
const harnessDoors = () => {
  const over = (harnesses?: EngineOptions['harnesses'], defaultHarness?: string, more: Partial<EngineOptions> = {}) => {
    const journal = memoryStore();
    const engine = builtEngine(
      Engine.layer({
        root: scratch('ae-refusal-root-'),
        journal: asyncStore(journal),
        ...(harnesses ? { harnesses } : {}),
        ...(defaultHarness ? { defaultHarness } : {}),
        ...more,
      }),
    );
    return { engine, journal };
  };
  const picky: HarnessSpec = {
    name: 'picky',
    can: [],
    command: () => ({ cmd: 'true', args: [] }),
    refuses: (task) => (task.config?.model === 'huge' ? 'picky runs no huge models' : undefined),
  };
  const own = { ...asyncOps(fakeHarness(new Map())), refuses: (task: TaskSpec) => (task.brief === 'no' ? 'own runs no "no"' : undefined) };
  const bare: HarnessSpec = { name: 'bare', can: [], command: () => ({ cmd: 'sh', args: ['-c', 'true'] }) };
  const windowed: HarnessSpec = { ...bare, name: 'windowed', can: ['contextTokens'], contextTokens: { least: 8_000, most: 32_000 } };
  const runner: AsyncRunner = { spawn: async () => {}, observe: async () => new Map(), stop: async () => {}, logs: async () => '' };
  return {
    shipped: over(),
    flags: over({ claude: 'claude', codex, bare, check }),
    codexOnly: over({ codex }),
    brought: over({ picky, fake: asyncOps(fakeHarness(new Map())) }, 'picky'),
    own: over({ own }, 'own'),
    windows: over({ bare, windowed, runner: asyncOps(runner) }),
    limited: over({ claude: 'claude', remote: { url: 'https://a.example' } }, 'claude', { defaultLimits: { memory: '6Gi' } }),
  };
};
type Doors = ReturnType<typeof harnessDoors>;

/**
 * What only an engine refuses, since it has harnesses to ask: the harness's own words (a mode, an effort, a list Codex has no
 * place for), a knob the harness lacks, Claude Code's own flags off Claude Code, and what a harness brought as a spec or as its
 * own `RunnerOps` says. Each on the engine `door` names, with `spec` beside `ok`.
 */
const HARNESS_REFUSALS: Array<{ name: string; door: keyof Doors; spec: Record<string, unknown>; reason: string; led?: RegExp }> = [
  {
    name: 'a harness the engine does not have, rather than run the task on the fallback',
    door: 'shipped',
    spec: { harness: 'banana' },
    reason: 'BadArgument',
  },
  {
    name: "a permission mode outside Claude Code's own words",
    door: 'shipped',
    spec: { config: { permissionMode: 'yolo' } },
    reason: 'BadArgument',
  },
  {
    name: "Codex's sandbox on claude",
    door: 'shipped',
    spec: { harness: 'claude', config: { permissionMode: 'read-only' } },
    reason: 'BadArgument',
  },
  {
    name: '`claude-detached`, whose `claude -p` this runtime no longer runs, naming the harness that runs the same session',
    door: 'shipped',
    spec: { harness: 'claude-detached' },
    reason: 'BadArgument',
  },
  {
    name: "Claude Code's mode on codex",
    door: 'shipped',
    spec: { harness: 'codex', config: { permissionMode: 'auto' } },
    reason: 'BadArgument',
  },
  {
    name: 'an effort Claude Code does not have, which it would have ignored',
    door: 'shipped',
    spec: { config: { effort: 'extreme' } },
    reason: 'BadArgument',
  },
  {
    name: 'an effort Codex does not have',
    door: 'shipped',
    spec: { harness: 'codex', config: { effort: 'extreme' } },
    reason: 'BadArgument',
  },
  {
    name: 'a deny list on codex',
    door: 'shipped',
    spec: { harness: 'codex', config: { disallowedTools: ['SendMessage'] } },
    reason: 'BadArgument',
  },
  {
    name: 'an allow list on codex',
    door: 'shipped',
    spec: { harness: 'codex', config: { allowedTools: ['Write(**)'] } },
    reason: 'BadArgument',
  },
  {
    name: 'an SSE server on codex',
    door: 'shipped',
    spec: { harness: 'codex', config: { mcp: { docs: { type: 'sse', url: 'https://h/sse' } } } },
    reason: 'BadArgument',
  },
  {
    name: 'a spend cap on codex',
    door: 'shipped',
    spec: { harness: 'codex', config: { budgetUsd: 5 } },
    reason: 'BadArgument',
  },
  ...['codex', 'bare', 'check'].map((harness) => ({
    name: `claude.remoteControl on ${harness}, a process of its own no control request reaches, ahead of the bag's own refusal`,
    door: 'flags' as const,
    spec: { harness, config: { claude: { remoteControl: true } } },
    reason: 'BadArgument',
    led: new RegExp(`^\`claude\\.remoteControl\`.*\`${harness}\`.*File the task on \`claude\`, or leave \`claude\\.remoteControl\` off`),
  })),
  {
    name: 'claude.remoteControl on an engine none of whose harnesses bridges a session',
    door: 'codexOnly',
    spec: { config: { claude: { remoteControl: true } } },
    reason: 'BadArgument',
    led: /the `codex` harness.*Leave `claude\.remoteControl` off: none of this engine's harnesses bridges a session/,
  },
  ...['claude'].flatMap((harness) =>
    [99_999, 1_000_001, 1_000].map((contextTokens) => ({
      name: `contextTokens: ${contextTokens} on ${harness}, outside what Claude Code takes — it refuses one as it parses its arguments, so a spawn would fail on every pass`,
      door: 'shipped' as const,
      spec: { harness, config: { contextTokens } },
      reason: 'BadArgument',
    })),
  ),
  {
    name: 'contextTokens on codex',
    door: 'shipped',
    spec: { harness: 'codex', config: { contextTokens: 200000 } },
    reason: 'BadArgument',
  },
  {
    name: 'contextTokens on a HarnessSpec that declares no windows',
    door: 'windows',
    spec: { harness: 'bare', config: { contextTokens: 16_000 } },
    reason: 'BadArgument',
  },
  {
    name: 'contextTokens outside the windows a HarnessSpec declares',
    door: 'windows',
    spec: { harness: 'windowed', config: { contextTokens: 64_000 } },
    reason: 'BadArgument',
  },
  {
    name: "contextTokens on an engine none of whose harnesses sets a session's window",
    door: 'codexOnly',
    spec: { config: { contextTokens: 200000 } },
    reason: 'BadArgument',
  },
  {
    name: 'a harness brought as a spec is asked its own refusals',
    door: 'brought',
    spec: { config: { model: 'huge' } },
    reason: 'BadArgument',
  },
  {
    name: "a memory limit on a remote agent, whose process is the other party's",
    door: 'limited',
    spec: { harness: 'remote', resources: { limits: { memory: '2Gi' } } },
    reason: 'BadArgument',
  },
  {
    name: 'a runner brought as its own RunnerOps is asked its own refusal',
    door: 'own',
    spec: { brief: 'no' },
    reason: 'BadArgument',
  },
];

describe("file: what only an engine refuses, in its harness's words or a brought harness's own — FileRefused, and nothing journalled", () => {
  let doors!: ReturnType<typeof harnessDoors>;
  beforeAll(() => {
    doors = harnessDoors();
  });
  for (const row of HARNESS_REFUSALS) {
    test(row.name, async () => {
      const { engine, journal } = doors[row.door];
      const before = await journal.list();
      const err = await Effect.runPromise(Effect.flip(engine.file({ ...ok, ...row.spec })));
      assert.deepEqual([err._tag, (err as { reason?: string }).reason], ['FileRefused', row.reason]);
      if (row.led) assert.match(err.message, row.led, 'the bridge is asked ahead of the bag of Claude Code flags');
      assert.deepEqual(await journal.list(), before, 'nothing was journalled');
    });
  }
});

describe("file: an id the Task door refuses — one no file can be named by, or one already filed — is the caller's refusal: FileRefused, exit 2, and nothing more journalled", () => {
  const ROWS = [
    { name: 'an id that holds a `/`', id: 'a/b', first: false },
    { name: 'an id already filed', id: 'twice', first: true },
  ];
  for (const row of ROWS) {
    test(row.name, async () => {
      const { engine, journal } = harnessDoors().shipped;
      if (row.first) await Effect.runPromise(engine.file({ ...ok, id: row.id }));
      const before = await journal.list();
      const err = await Effect.runPromise(Effect.flip(engine.file({ ...ok, id: row.id })));
      assert.equal(err._tag, 'FileRefused', err.message);
      assert.equal((refusalWords('file')(err) as { exitCode?: number }).exitCode, 2);
      assert.deepEqual(await journal.list(), before, 'nothing was journalled');
      if (row.first) assert.equal((await journal.read(row.id)).length, 1, 'the first filing stands alone');
    });
  }
});

/** The filing event a task was journalled with. */
const filedOf = async (journal: AsyncJournal, id: string) => (await journal.read(id))[0] as Extract<Event, { kind: 'filed' }>;

/**
 * What `file` takes, and how it carries it: on the record for the runner, under `config` and nowhere else, and read back by `view`.
 * Each row files through the door it names and reads what it journalled.
 */
const TAKEN: Array<{
  name: string;
  door: keyof Doors;
  spec: Record<string, unknown>;
  holds: (filed: Extract<Event, { kind: 'filed' }>, view: TaskView) => void;
}> = [
  ...(
    [
      ['codex', { permissionMode: 'read-only' }],
      ['claude', { permissionMode: 'default' }],
      ['claude', { effort: 'xhigh' }],
      ['codex', { effort: 'minimal' }],
      ['claude', { tools: ['Read', 'Grep', 'Glob'] }],
      [
        'claude',
        {
          disallowedTools: [
            'SendMessage',
            'Bash(npm run build)',
            'mcp__playwright__browser_run_code_unsafe',
            'Read(//home/**)',
            `Bash(git commit -m 'wip')`,
          ],
        },
      ],
      [
        'claude',
        { allowedTools: ['Write(**)', 'Edit(**)', 'Bash(npm test)', 'mcp__playwright__browser_navigate', `Bash(git commit -m 'wip')`] },
      ],
      ['claude', { mcp: { docs: { type: 'sse', url: 'https://h/sse' } } }],
      [
        'claude',
        {
          mcp: {
            browser: { command: 'npx', args: ['-y', '@playwright/mcp'], env: { HEADLESS: '1' } },
            docs: { type: 'http', url: 'https://h/mcp' },
          },
        },
      ],
      ['claude', { claude: { remoteControl: true } }],
    ] as Array<[string, HarnessArgs]>
  ).map(([harness, config]) => ({
    name: `${harness} journals ${JSON.stringify(config)} on the record, for the runner`,
    door: 'shipped' as const,
    spec: { harness, config },
    holds: (filed: Extract<Event, { kind: 'filed' }>) => assert.deepEqual(filed.config, config),
  })),
  ...(['claude'] as const).map((harness) => ({
    name: `a job keeps its spend cap on ${harness}, under config and nowhere else: the SDK ends the session at it`,
    door: 'shipped' as const,
    spec: { harness, config: { budgetUsd: 0.25 } },
    holds: (filed: Extract<Event, { kind: 'filed' }>, view: TaskView) => {
      assert.deepEqual(filed.config, { budgetUsd: 0.25 }, 'on the record, for the runner');
      assert.equal('budgetUsd' in filed, false, 'and nowhere else');
      assert.equal(view.state.config?.budgetUsd, 0.25);
    },
  })),
  ...[1, -1, 2 ** 31 - 1].map((priority) => ({
    name: `a whole priority in int32, ${priority}, carried on the record`,
    door: 'shipped' as const,
    spec: { harness: 'codex', priority },
    holds: (_: unknown, view: TaskView) => assert.equal(view.state.priority, priority),
  })),
  ...([undefined, 'Always'] as const).map((restartPolicy) => ({
    name: `claude.remoteControl on a Claude Code ${restartPolicy ? 'long-lived session' : 'job'}, on the record and read back: the bridge opens at init on either`,
    door: 'shipped' as const,
    spec: { config: { claude: { remoteControl: true } }, ...(restartPolicy ? { restartPolicy } : {}) },
    holds: (filed: Extract<Event, { kind: 'filed' }>, view: TaskView) => {
      assert.deepEqual(filed.config, { claude: { remoteControl: true } }, 'on the record, for the runner');
      assert.equal(view.state.config?.claude?.remoteControl, true);
      assert.equal(filed.restartPolicy, restartPolicy);
    },
  })),
  {
    name: "restartPolicy: 'Always' on claude with no other field: a long-lived session, no `background` asked",
    door: 'shipped',
    spec: { restartPolicy: 'Always' },
    holds: (filed) => {
      assert.equal(filed.restartPolicy, 'Always');
      assert.equal(filed.config, undefined);
    },
  },
  {
    name: 'claude.remoteControl on claude, on the record and read back',
    door: 'flags',
    spec: { config: { claude: { remoteControl: true } } },
    holds: (filed, view) => {
      assert.deepEqual(filed.config, { claude: { remoteControl: true } }, 'on the record, for the runner');
      assert.equal(view.state.config?.claude?.remoteControl, true);
    },
  },
  ...(
    [
      ['claude', 200000],
      ['claude', 100000],
      ['claude', 1000000],
    ] as const
  ).map(([harness, contextTokens]) => ({
    name: `contextTokens: ${contextTokens} on ${harness}, both ends of the range taken`,
    door: 'shipped' as const,
    spec: { harness, config: { contextTokens } },
    holds: (filed: Extract<Event, { kind: 'filed' }>, view: TaskView) => {
      assert.equal(filed.config?.contextTokens, contextTokens, 'on the record, for the runner');
      assert.equal(view.state.config?.contextTokens, contextTokens);
    },
  })),
  {
    name: 'a cwd resolved, the same directory a relative one names',
    door: 'shipped',
    spec: { cwd: path.resolve('repo') },
    holds: (filed) => assert.equal(filed.cwd, path.resolve('repo')),
  },
  {
    name: 'a harness brought as a runner is asked nothing of its mode',
    door: 'brought',
    spec: { harness: 'fake', config: { permissionMode: 'anything' } },
    holds: (filed) => assert.equal(filed.config?.permissionMode, 'anything'),
  },
  {
    name: 'a harness brought as a spec takes what its own refusal passes',
    door: 'brought',
    spec: { config: { model: 'small' } },
    holds: (filed) => assert.equal(filed.harness, 'picky'),
  },
  {
    name: 'a runner brought as its own RunnerOps takes what its refusal passes',
    door: 'own',
    spec: { brief: 'yes' },
    holds: (filed) => assert.equal(filed.brief, 'yes'),
  },
  {
    name: 'contextTokens inside the windows a HarnessSpec declares',
    door: 'windows',
    spec: { harness: 'windowed', config: { contextTokens: 16_000 } },
    holds: (filed) => assert.equal(filed.config?.contextTokens, 16_000),
  },
  {
    name: "the engine's default memory limit is never written onto a task filed with none: it lands on each attempt as it starts, as a LimitRange's default on a Pod when it is created",
    door: 'limited',
    spec: {},
    holds: (filed, view) => {
      assert.equal('resources' in filed, false, 'off the record, so a resize reaches it while it waits');
      assert.equal(view.state.resources, undefined);
    },
  },
  {
    name: "a task's own memory limit wins over the engine's default",
    door: 'limited',
    spec: { resources: { limits: { memory: '2Gi' } } },
    holds: (filed) => assert.deepEqual(filed.resources, { limits: { memory: '2Gi' } }),
  },
  {
    name: "the engine's default is not written onto a remote agent's task, which it would make unfileable",
    door: 'limited',
    spec: { harness: 'remote' },
    holds: (filed) => assert.equal('resources' in filed, false),
  },
  {
    name: 'an engine with no default files a task with no limit as it did',
    door: 'shipped',
    spec: {},
    holds: (filed) => assert.equal('resources' in filed, false),
  },
  {
    name: "contextTokens on a runner, which is a runner's own business",
    door: 'windows',
    spec: { harness: 'runner', config: { contextTokens: 5 } },
    holds: (filed) => assert.equal(filed.config?.contextTokens, 5),
  },
];

describe('file journals what it takes: on the record for the runner, under config and nowhere else, read back by view', () => {
  let doors!: ReturnType<typeof harnessDoors>;
  beforeAll(() => {
    doors = harnessDoors();
  });
  for (const row of TAKEN) {
    test(row.name, async () => {
      const { engine, journal } = doors[row.door];
      const id = await Effect.runPromise(engine.file({ ...ok, ...row.spec }));
      row.holds(await filedOf(journal, id), await Effect.runPromise(engine.view(id)));
    });
  }
  test('the core `file` journals a filing that refuses nothing, with every checked key set', async () => {
    const effect = coreDoor();
    const full: Filing = {
      ...ok,
      deadlineSeconds: 60,
      resumeFrom: 's-1',
      queued: true,
      holdOpen: true,
      config: {
        model: 'opus',
        effort: 'high',
        tools: ['Read', 'Grep'],
        disallowedTools: ['SendMessage', 'Bash(npm run build)'],
        allowedTools: ['Edit(**)'],
        mcp: { web: { command: 'npx', args: ['web'] } },
        contextTokens: 200000,
        claude: { remoteControl: true },
      },
    };
    const id = await effect.run(file(full));
    assert.deepEqual(await effect.listed(), [id]);
  });
  test('the core `file` journals a long-lived filing with its restart policy, and a filing without one as a job', async () => {
    const effect = coreDoor();
    const always = await effect.run(file({ ...ok, restartPolicy: 'Always', queued: true }));
    const job = await effect.run(file(ok));
    const filedIn = (id: string) => effect.run(Effect.flatMap(Journal, (j) => j.read(TaskId.read(id)))).then((es) => es[0]);
    const filed = await filedIn(always);
    assert.equal(filed.kind === 'filed' && filed.restartPolicy, 'Always');
    assert.equal(Object.hasOwn(await filedIn(job), 'restartPolicy'), false, 'a job journals no restart policy');
  });
  test("the core `file` journals a harness's own words it cannot check: it has no harness to ask", async () => {
    const effect = coreDoor();
    await effect.run(file({ ...ok, harness: 'banana', config: { permissionMode: 'yolo' } }));
    assert.equal(
      (await effect.listed()).length,
      1,
      "a harness's own words are its runner's to refuse: the day the core `file` refuses them, this test says so",
    );
  });
});

test("REFUSED at shipped defaults: Codex's arguments on a harness that is not Codex, by the engine, naming the harness that takes them — and taken on Codex", async () => {
  const mine: AsyncRunner = {
    async spawn() {},
    async observe() {
      return new Map();
    },
    async stop() {},
    async logs() {
      return '';
    },
  };
  const options: EngineOptions = {
    root: scratch('ae-codex-bag-'),
    journal: asyncStore(memoryStore()),
    harnesses: {
      claude: 'claude',
      codex,
      remote: { url: 'https://a.example' },
      mine: asyncOps(mine),
    },
  };
  const engine = builtEngine(Engine.layer(options));
  const refused = (spec: Filing) => Effect.runPromise(Effect.flip(engine.file(spec)));
  const config = { codex: { trustFrom: '/repo' } };
  for (const harness of ['claude', 'remote']) {
    const err = await refused({ ...ok, harness, config });
    assert.equal(err._tag, 'FileRefused', harness);
    assert.equal((err as { reason?: string }).reason, 'BadArgument', harness);
  }
  assert.ok(await Effect.runPromise(engine.file({ ...ok, harness: 'codex', config })), 'Codex takes them');
  assert.ok(await Effect.runPromise(engine.file({ ...ok, harness: 'mine', config })), 'a runner brought as its own is asked nothing');
  const lone = builtEngine(
    Engine.layer({ root: scratch('ae-codex-bag-'), journal: asyncStore(memoryStore()), harnesses: { claude: 'claude' } }),
  );
  await assert.rejects(
    Effect.runPromise(lone.file({ ...ok, harness: 'claude', config })),
    (e: Error) => (e as { _tag?: string; reason?: string })._tag === 'FileRefused' && (e as { reason?: string }).reason === 'BadArgument',
  );
});

test('REFUSED at shipped defaults: a long-lived task on a harness that ends its session with its turn, by the engine, naming the harnesses that keep one open — and taken on those', async () => {
  const mine: AsyncRunner = {
    async spawn() {},
    async observe() {
      return new Map();
    },
    async stop() {},
    async logs() {
      return '';
    },
  };
  const options: EngineOptions = {
    root: scratch('ae-long-lived-'),
    journal: asyncStore(memoryStore()),
    harnesses: { claude: 'claude', hers: 'claude', codex, remote: { url: 'https://a.example' }, mine: asyncOps(mine) },
  };
  const engine = builtEngine(Engine.layer(options));
  const refused = (spec: Filing) => Effect.runPromise(Effect.flip(engine.file(spec)));
  for (const harness of ['codex', 'remote']) {
    const err = await refused({ ...ok, harness, restartPolicy: 'Always' });
    assert.equal(err._tag, 'FileRefused', harness);
    assert.equal((err as { reason?: string }).reason, 'BadArgument', harness);
  }
  for (const harness of ['claude', 'hers'])
    assert.ok(
      await Effect.runPromise(engine.file({ ...ok, harness, restartPolicy: 'Always' })),
      `a harness configured \`'claude'\` keeps it open, attached, with no other field: ${harness}`,
    );
  assert.ok(
    await Effect.runPromise(engine.file({ ...ok, harness: 'mine', restartPolicy: 'Always' })),
    'a runner brought as its own is asked nothing',
  );
  const jobs = builtEngine(Engine.layer({ root: scratch('ae-long-lived-'), journal: asyncStore(memoryStore()), harnesses: { codex } }));
  const none = await Effect.runPromise(Effect.flip(jobs.file({ ...ok, harness: 'codex', restartPolicy: 'Always' })));
  assert.equal(none._tag, 'FileRefused');
  assert.ok(none.message.includes('Leave `restartPolicy` off'), none.message);
});

test('REFUSED: `mayAsk: true` on a session this runtime does not hold attached, and taken on the one it does', async () => {
  const options = {
    root: scratch('ae-may-ask-'),
    journal: asyncStore(memoryStore()),
    harnesses: { claude: 'claude' as const, hers: 'claude' as const, codex },
  };
  const engine = builtEngine(Engine.layer(options));
  const refused = (spec: Filing) => Effect.runPromise(Effect.flip(engine.file(spec)));
  const asked = { ...ok, config: { mayAsk: true } };
  const job = await refused({ ...asked, harness: 'claude' });
  assert.equal(job._tag, 'FileRefused');
  assert.equal(job.reason, 'BadArgument');
  assert.ok(job.message.includes('mayAsk: true'), job.message);
  const elsewhere = await refused({ ...asked, harness: 'codex' });
  assert.equal(elsewhere.reason, 'BadArgument');
  assert.match(elsewhere.message, /`codex`/);
  assert.ok(
    await Effect.runPromise(engine.file({ ...ok, harness: 'claude', restartPolicy: 'Always', config: { mayAsk: true } })),
    'the long-lived `claude` session this runtime holds attached holds a call open, so it takes it',
  );
  assert.ok(
    await Effect.runPromise(engine.file({ ...ok, harness: 'hers', restartPolicy: 'Always', config: { mayAsk: true } })),
    'which harnesses hold a call is read off their configuration (`heldHarnessesOf`), never off the name: a harness named anything and configured `claude` holds one',
  );
  assert.match(
    (await refused({ ...asked, harness: 'hers' })).message,
    /the `hers` harness runs this task as a job/,
    'the same harness filed as a job is refused as one',
  );
});

test("REFUSED: a list in `enabledSkills` on a road that cannot close a session's skills, and taken on Claude Code's SDK roads", async () => {
  const bare: HarnessSpec = { name: 'bare', can: [], command: () => ({ cmd: 'true', args: [] }) };
  const options = {
    root: scratch('ae-enabled-skills-'),
    journal: asyncStore(memoryStore()),
    harnesses: { claude: 'claude' as const, bare, codex },
  };
  const engine = builtEngine(Engine.layer(options));
  const listed = { ...ok, config: { enabledSkills: ['my-plugin:review'] } };
  const roads: Array<[string, Filing]> = [
    ['a spec that does not declare `enabledSkills`', { ...listed, harness: 'bare' }],
    ['Codex', { ...listed, harness: 'codex' }],
  ];
  for (const [road, spec] of roads) {
    const refused = await Effect.runPromise(Effect.flip(engine.file(spec)));
    assert.equal(refused._tag, 'FileRefused', road);
  }
  assert.ok(
    await Effect.runPromise(engine.file({ ...listed, harness: 'claude' })),
    'a job of `claude` runs on the Agent SDK, which takes the list',
  );
  assert.ok(
    await Effect.runPromise(engine.file({ ...listed, harness: 'claude', restartPolicy: 'Always' })),
    'a long-lived `claude` session runs attached, on the Agent SDK',
  );
  for (const harness of ['bare', 'codex']) {
    assert.ok(await Effect.runPromise(engine.file({ ...ok, harness, config: { enabledSkills: 'default' } })), `'default' on ${harness}`);
  }
  assert.equal(claudeRefuses(listed), undefined, "and Claude Code's job takes it");
});

test("Claude Code's own runners refuse Codex's arguments, so a runner reached without the engine's door refuses them too", () => {
  const task = { ...ok, config: { codex: { trustFrom: '/repo' } } };
  const says =
    '`codex: {"trustFrom":"/repo"}` gives Codex arguments of its own, and Claude Code is not Codex. Leave `codex` off a Claude Code task.';
  assert.equal(claudeRefuses(task), says);
  assert.equal(claudeJob.refuses!(task), says);
  assert.equal(codex.refuses!(task), undefined);
});
