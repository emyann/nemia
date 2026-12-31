/**
 * A store of finished runs and runs in flight to measure the daemon on: `node --max-old-space-size=8192 tools/store-measure/seed.ts --out
 * <dir> [--finished 10000] [--open 10] [--batch 500] [--headers N]`. It writes `<dir>/wf` (the workflows' store),
 * `<dir>/ae` (the runtime's), `<dir>/volume` (the one folder the factory `measure` works on, with the workflows
 * `measure-seed` and `measure-probe`) and `<dir>/seed.json` (the counts, the commit, the seconds it took, the bytes of each folder and
 * of a finished run).
 *
 * It writes through the product's own doors, never by hand: the factory through the Factory door, each run's record through the Run door
 * (so the model's `Run` decodes every record), each task's journal as rows of the store (`taskEntriesWritten`, so the feed is
 * the rows' own), and after each batch the daemon's pass runs once over the store (`passOf`), which writes the statuses as a
 * daemon that has run on the store leaves them, a finished run's open flag is closed where its stamp is still the one read, as
 * the daemon closes it (a finished run holds none, so a start reads none of them), and `statsRecorded` writes the rows of the batch's
 * finished runs as the daemon's passes do (`run_facts`, `tries`, `checks`; `seed.json`'s `statsRecords` counts the runs and their bytes),
 * so every read and start measured after it finds the rows a daemon leaves. A finished run is a build run's shape: four
 * session steps in a chain (`plan`, `make`, `check`, `finish`), `make` tried twice, about 4 KB of closeout a step, a folder place. A run
 * in flight has one command node, `sleep 3600`, written after the last pass, so only a daemon files and starts it. `--finished 0`
 * gives the same runs in flight and none finished: the store bar 3 of `bars.ts` compares against. `--headers N` files each session step
 * with N remote servers, each with a header in plain text, as a release before headers named Secrets filed them, and packs the older half
 * of the settled journals (from 300 finished runs: the sweep waits for a journal four days old): the store the upgrade that moves the
 * headers is timed on (`baselines/headers-moved1.txt`).
 *
 * It refuses, exit 2, an `--out` inside either live store, inside the checkout, or already holding files, before it writes anything;
 * exit 1 where a pass fails (naming the batch it reached) or the fence refused anything.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Context, Effect, Layer } from 'effect';
import { installFence, SEEDED } from './fence.ts';
import { commitHere, copyEnvOf, machineNow, statsRecordsOf } from './report.ts';
import { buildSteps, ROUNDS_RUN, roundsJournaled, roundsRead, roundsRecord, roundsRefusal } from './rounds.ts';
import { passOf, recordingOf, serving } from './served.ts';

/** What the seed was asked. */
export type SeedAsked = { out: string; finished: number; open: number; batch: number; rounds: number; headers: number };

const USAGE = 'usage: node tools/store-measure/seed.ts --out <dir> [--finished N] [--open N] [--batch N] [--rounds N] [--headers N]';

const FLAGS = ['--out', '--finished', '--open', '--batch', '--rounds', '--headers'];

/** The checkout this file is in. */
const CHECKOUT = path.resolve(import.meta.dirname, '..', '..');

/** How long after a task settled the daemon's sweep takes its journal into a pack, in ms (`JOURNAL_HOLD`). */
const PACKED_AFTER = 3 * 86_400_000;

/** The factory the seed makes, and the two workflows of its volume. */
export const SEEDED_FACTORY = 'measure';
export const SEED_WORKFLOW = 'measure-seed';
export const PROBE_WORKFLOW = 'measure-probe';

/** The id of the n-th finished run of the seed, from 1. */
export const finishedId = (n: number) => `${SEEDED.finished}${String(n).padStart(5, '0')}`;

/** The id of the n-th run in flight of the seed, from 1. */
export const openId = (n: number) => `${SEEDED.open}${String(n).padStart(2, '0')}`;

/** Whether `inner` is `outer` or under it. */
const under = (inner: string, outer: string) => {
  const rel = path.relative(path.resolve(outer), path.resolve(inner));
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
};

/**
 * The arguments, or the words that say how to call the seed.
 * @param args The command's arguments.
 * @param env The environment the live stores default from (`WF_ROOT`, `AE_ROOT`, `HOME`).
 */
export function seedArgsOf(args: readonly string[], env: NodeJS.ProcessEnv) {
  const given: Record<string, string> = {};
  for (let i = 0; i < args.length; i += 2) {
    const flag = args[i] ?? '';
    if (!FLAGS.includes(flag)) return `${flag} is not a flag of the seed. ${USAGE}`;
    const value = args[i + 1];
    if (value === undefined || (value.startsWith('--') && flag !== '--out')) return `${flag} takes a value. ${USAGE}`;
    given[flag] = value;
  }
  const raw = given['--out'];
  if (raw === undefined) return `--out <dir> names where the seed is written. ${USAGE}`;
  const counts: Record<string, number> = {};
  for (const [flag, fallback, least] of [
    ['--finished', '10000', 0],
    ['--open', '10', 0],
    ['--batch', '500', 1],
    ['--rounds', '0', 0],
    ['--headers', '0', 0],
  ] as const) {
    const text = given[flag] ?? fallback;
    if (!/^\d+$/.test(text) || Number(text) < least)
      return `${flag} ${text} is not a whole number from ${least}: ${flag} ${fallback}. ${USAGE}`;
    counts[flag] = Number(text);
  }
  const out = path.resolve(raw);
  const home = env.HOME ?? os.homedir();
  const live = [
    path.resolve(env.WF_ROOT ?? path.join(home, '.agent-workflows')),
    path.resolve(env.AE_ROOT ?? path.join(home, '.agent-engine')),
  ];
  const inside = live.find((store) => under(out, store));
  if (inside) return `--out ${out} is inside ${inside}, a live store: name a folder outside both stores. ${USAGE}`;
  if (under(out, CHECKOUT)) return `--out ${out} is inside the checkout: name a folder outside it, in the temp folder. ${USAGE}`;
  if (fs.existsSync(out) && fs.readdirSync(out).length > 0)
    return `--out ${out} already holds files: name a folder that is empty or not there. ${USAGE}`;
  return {
    out,
    finished: counts['--finished'],
    open: counts['--open'],
    batch: counts['--batch'],
    rounds: counts['--rounds'],
    headers: counts['--headers'],
  } satisfies SeedAsked;
}

const AGENT = '---\ndescription: Use this when a measure needs a node that runs a command.\n---\nYou run the command.\n';

/**
 * About 48 KB of node text. A real finished build run's steps are 196 KB at the median (read off the live store), nearly all of
 * it its workflow's nodes, each holding its prompt and its agent's text, so a seeded node holds as much. The runs share one copy, as
 * the frozen store keeps them by digest. The probe's command carries it too, as a comment after `true` (a command node has no body), so
 * that a per-run copy of a workflow, or steps held in a record, cross the ceilings of bar 8 (`bars.ts`) instead of slipping under them.
 */
const NODE_TEXT = 'The node says what the step is for, what it reads, what it writes and when it is done. '.repeat(550);

/** The step of the finished run's workflow, as the frozen store holds it. */
const sessionStep = (name: string, after: string[], retries?: number) => ({
  name,
  after,
  body: `Do the ${name} of the change and say what you did.\n\n${NODE_TEXT}`,
  harness: 'claude',
  workspace: 'folder',
  permissionMode: 'dontAsk',
  ...(retries === undefined ? {} : { retries }),
});

const STEPS = ['plan', 'make', 'check', 'finish'] as const;

/** The steps every finished run froze, and the one command node every run in flight froze. */
export const FINISHED_STEPS = [
  sessionStep('plan', []),
  sessionStep('make', ['plan'], 1),
  sessionStep('check', ['make']),
  sessionStep('finish', ['check']),
];
export const OPEN_STEPS = [{ name: 'hold', after: [], body: 'Hold for an hour.', run: 'sleep 3600', workspace: 'folder' }];

/** The volume's workflows and agent, written under `volume`. */
function volumeWritten(volume: string) {
  const files: [string, string][] = [
    ['workflows/agents/measurer.md', AGENT],
    [
      `workflows/${PROBE_WORKFLOW}/WORKFLOW.md`,
      '---\ndescription: Run a command that returns at once, for the measure to time a start.\n---\n',
    ],
    [
      `workflows/${PROBE_WORKFLOW}/probe.md`,
      `---\nkind: command\nrun: "true # ${NODE_TEXT.trim()}"\nagent: measurer\nplace: folder\n---\n`,
    ],
    [
      `workflows/${SEED_WORKFLOW}/WORKFLOW.md`,
      '---\ndescription: Hold a session for an hour, for the measure to read a run in flight.\n---\n',
    ],
    [`workflows/${SEED_WORKFLOW}/hold.md`, '---\nkind: command\nrun: sleep 3600\nagent: measurer\nplace: folder\n---\n'],
  ];
  for (const [file, text] of files) {
    fs.mkdirSync(path.dirname(path.join(volume, file)), { recursive: true });
    fs.writeFileSync(path.join(volume, file), text);
  }
}

/** About 4 KB of closeout text. */
const BODY = 'The change is made as briefed and its checks are read. '.repeat(75);

/** The record of the finished run `id`, made `at` ms, naming its frozen steps by `stepsFiles`. */
function finishedRecord(id: string, at: number, wf: string, volume: string, stepsFiles: string) {
  const work = path.join(wf, 'runs', id, 'work');
  const dir = path.join(volume, 'workflows', SEED_WORKFLOW);
  const ago = (ms: number) => new Date(at + ms).toISOString();
  return {
    id,
    place: { kind: 'folder' },
    workspace: work,
    brief: `Seeded run ${id}\n\nA finished run written by the store's measure.`,
    workflowDir: dir,
    stepsFiles,
    factory: SEEDED_FACTORY,
    createdAt: ago(0),
    steps: {
      plan: { taskId: `${id}-plan`, workspace: path.join(work, 'plan') },
      make: { taskId: `${id}-make-try2`, workspace: path.join(work, 'make'), tries: [{ taskId: `${id}-make`, cause: 'retries' }] },
      check: { taskId: `${id}-check`, workspace: path.join(work, 'check') },
      finish: { taskId: `${id}-finish`, workspace: path.join(work, 'finish') },
    },
  };
}

/** The record of the run in flight `id`: one command node, nothing filed yet. */
function openRecord(id: string, at: number, volume: string, stepsFiles: string) {
  return {
    id,
    place: { kind: 'folder' },
    workspace: os.tmpdir(),
    brief: `Seeded run ${id}\n\nA run in flight written by the store's measure.`,
    workflowDir: path.join(volume, 'workflows', SEED_WORKFLOW),
    stepsFiles,
    factory: SEEDED_FACTORY,
    createdAt: new Date(at).toISOString(),
    steps: {},
  };
}

/** The events of one task: filed, tried once, and settled; `failed` for a try that ends in failure. */
function taskEvents(
  id: string,
  task: string,
  step: string,
  at: number,
  failed: boolean,
  cwd: string,
  closeout: object = { outcome: 'done', summary: `Did ${step}.`, body: BODY, needs: null, artifacts: [] },
) {
  const iso = (ms: number) => new Date(at + ms).toISOString();
  return [
    { kind: 'filed', at: iso(0), brief: `Do the ${step}.`, cwd, maxAttempts: 1, harness: 'claude', permissionMode: 'dontAsk' },
    { kind: 'starting', at: iso(100), attempt: 1 },
    { kind: 'spawned', at: iso(200), attempt: 1 },
    failed
      ? { kind: 'ended', at: iso(900), attempt: 1, sessionId: `ae/${task}/1`, observed: 'failed', reason: 'harness' }
      : { kind: 'ended', at: iso(900), attempt: 1, sessionId: `ae/${task}/1`, observed: 'done', reason: 'harness', closeout },
    { kind: 'settled', at: iso(1000), outcome: failed ? 'failed' : 'succeeded' },
  ];
}

/**
 * The bytes of the files under `dir`.
 * @param dir The folder to size, 0 where it is not there.
 */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- a recursive function's type cannot be inferred
export function bytesUnder(dir: string): number {
  if (!fs.existsSync(dir)) return 0;
  let total = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const at = path.join(dir, entry.name);
    total += entry.isDirectory() ? bytesUnder(at) : entry.isFile() ? fs.statSync(at).size : 0;
  }
  return total;
}

/** A finished run's bytes: its record, and its share of the store's two folders. */
function perRun(sizes: { wf: number; engine: number }, finished: number, record: object) {
  return {
    record: Buffer.byteLength(JSON.stringify(record)),
    wf: Math.round(sizes.wf / finished),
    engine: Math.round(sizes.engine / finished),
  };
}

/**
 * What `seed.json` holds: `bytes` of the store's folders (`engine` is the runtime's, kept inside `wf`, and not counted in `wf`), and what
 * a finished run weighs, the folders' bytes shared over the finished runs.
 */
export type SeedRecord = {
  commit: string;
  date: string;
  machine: ReturnType<typeof machineNow>;
  counts: { finished: number; open: number; batch: number; rounds: number; headers: number };
  rounds: Awaited<ReturnType<typeof roundsRead>> | null;
  finished: { first: string; last: string } | null;
  open: string[];
  seconds: number;
  bytes: { wf: number; engine: number; volume: number; db: number; frozen: number };
  perFinishedRun: { record: number; wf: number; engine: number } | null;
  statsRecords: Awaited<ReturnType<typeof statsRecordsOf>>;
};

/** Create the seeded factory, through the Factory door.
 * @param orch The orchestrator's entry.
 * @param wf The store's root.
 * @param volume The volume's folder.
 */
async function factoryMade(orch: typeof import('agent-orchestrator'), wf: string, volume: string) {
  await Effect.runPromise(
    orch.doorAt(wf, (door) =>
      door.factories.create({
        name: SEEDED_FACTORY,
        volumes: [{ path: volume, readOnly: false }],
        workflows: [PROBE_WORKFLOW],
        hires: {},
        schedules: {},
      }),
    ) as Effect.Effect<unknown>,
  );
}

/**
 * Closes the open flag of the finished run `id` through the Run door, where its stamp is the one read, as the daemon does.
 * @param orch The orchestrator's entry.
 * @param rootLayer The layer that gives the store's root.
 * @param id The finished run.
 */
async function closed(orch: typeof import('agent-orchestrator'), rootLayer: ReturnType<typeof orch.storeRootLayer>, id: string) {
  await Effect.runPromise(
    Effect.flatMap(orch.RunDoor, (door) =>
      Effect.flatMap(door.runs.stamp(id as never), (stamp) => (stamp === undefined ? Effect.void : door.runs.close(id as never, stamp))),
    ).pipe(Effect.provide(rootLayer)) as Effect.Effect<unknown>,
  );
}

/**
 * Writes the journal of each step's tasks of the run `id` as rows, the make step's first try failed.
 * @param written Writes a task's events as rows of the store.
 * @param wf The store's root.
 * @param id The run.
 * @param at When the run began, in ms.
 */
function tasksJournaled(written: (task: string, events: readonly object[]) => void, wf: string, id: string, at: number) {
  for (const [i, step] of STEPS.entries()) {
    const cwd = path.join(wf, 'runs', id, 'work', step);
    const tries =
      step === 'make' ? [[`${id}-make`, true] as const, [`${id}-make-try2`, false] as const] : [[`${id}-${step}`, false] as const];
    for (const [j, [task, failed]] of tries.entries()) written(task, taskEvents(id, task, step, at + (i * 2 + j) * 2000, failed, cwd));
  }
}

/**
 * The events of a task, its filing given `headers` remote servers, each with a header in plain text of about a token's length.
 * @param events The task's events, the filing first.
 * @param headers How many servers the filing is given; none leaves the events as they are.
 */
function headered(events: readonly object[], headers: number) {
  if (headers === 0) return events;
  const servers = Array.from({ length: headers }, (_, n) => [
    `remote-${n + 1}`,
    { type: 'http', url: `https://remote-${n + 1}.example/mcp`, headers: { Authorization: `Bearer ${'seeded'.repeat(10)}${n + 1}` } },
  ]);
  return events.map((event, i) => (i === 0 ? { ...event, config: { mcp: Object.fromEntries(servers) } } : event));
}

/** What the runs are written with: the seed's own handles, as `seeded` holds them. */
type Writing = {
  asked: SeedAsked;
  wf: string;
  volume: string;
  now: number;
  finishedFiles: string;
  orch: typeof import('agent-orchestrator');
  rootLayer: ReturnType<typeof import('agent-orchestrator').storeRootLayer>;
  served: Awaited<ReturnType<typeof serving>>;
  create: (record: { id: string }) => Promise<unknown>;
  pass: () => Promise<unknown>;
  recordedStats: () => Promise<unknown>;
  keepSteps: (wf: string, steps: readonly object[]) => string;
  taskEntriesWritten: (wf: string, task: string, events: readonly unknown[]) => void;
};

/**
 * Writes the finished runs batch by batch through the doors: a pass after each, their open flags closed, their stats recorded.
 * @param c The seed's handles.
 * @param progress Where a line of progress goes.
 */
async function finishedWritten(c: Writing, progress: (line: string) => void) {
  const { asked, wf } = c;
  const tasks = (id: string, at: number) =>
    tasksJournaled((task, events) => c.taskEntriesWritten(wf, task, headered(events, asked.headers)), wf, id, at);
  for (let from = 1; from <= asked.finished; from += asked.batch) {
    const to = Math.min(asked.finished, from + asked.batch - 1);
    for (let n = from; n <= to; n++) {
      const id = finishedId(n);
      const at = c.now - (asked.finished - n + 1) * 600_000;
      await c.create(finishedRecord(id, at, wf, c.volume, c.finishedFiles));
      tasks(id, at);
    }
    try {
      await c.pass();
    } catch (err) {
      throw new Error(`the pass after finished runs ${from}-${to} failed: ${(err as Error).message}`, { cause: err });
    }
    for (let n = from; n <= to; n++) await closed(c.orch, c.rootLayer, finishedId(n));
    await c.recordedStats();
    progress(`finished ${to} of ${asked.finished}`);
  }
}

/**
 * Writes the run of `--rounds` through the doors, passes once over it, closes it and records its stats as a finished batch's are, then
 * reads it back through the api and refuses (naming the fix) a run that does not read as finished on its last round.
 * @param c The seed's handles.
 * @param progress Where a line of progress goes.
 */
async function roundsSeeded(c: Writing, progress: (line: string) => void) {
  const { asked, wf } = c;
  const at = c.now - 300_000;
  const files = c.keepSteps(wf, buildSteps(asked.rounds, NODE_TEXT));
  await c.create(roundsRecord(asked.rounds, at, wf, c.volume, files, path.join(c.volume, 'workflows', SEED_WORKFLOW)));
  const written = roundsJournaled(
    (task, events) => c.taskEntriesWritten(wf, task, events),
    (task, step, when, closeout, cwd) => taskEvents(ROUNDS_RUN, task, step, when, false, cwd, closeout),
    wf,
    at,
    asked.rounds,
  );
  await c.pass();
  await closed(c.orch, c.rootLayer, ROUNDS_RUN);
  await c.recordedStats();
  const read = await roundsRead(c.served.built.app, c.served.token, asked.rounds);
  const refusal = roundsRefusal(read, asked.rounds, written.pictures);
  if (refusal) throw new Error(refusal);
  progress(`rounds ${asked.rounds}: ${read.state}`);
  return read;
}

/**
 * Packs the journals that settled before `before`, as the daemon's sweep would.
 * @param packedAt The sweep, made on a store at a time.
 * @param wf The store's root.
 * @param before The time the journals packed settled before, in ms.
 * @param progress Where a line of progress goes.
 */
async function halfPacked(
  packedAt: (wf: string, now: number) => Promise<{ journals: number; packs: number }>,
  wf: string,
  before: number,
  progress: (line: string) => void,
) {
  const { journals, packs } = await packedAt(wf, before + PACKED_AFTER);
  progress(`packed ${journals} journals into ${packs} packs`);
}

/**
 * Write the seed asked: the volume, the factory, the runs and their journals, a pass after each batch, and `seed.json`.
 * @param asked What the seed was asked.
 * @param progress Where a line of progress goes, one per batch.
 */
export async function seeded(asked: SeedAsked, progress: (line: string) => void) {
  const started = performance.now();
  const root = asked.out;
  const fence = installFence([root]);
  try {
    const volume = path.join(root, 'volume');
    fs.mkdirSync(volume, { recursive: true });
    volumeWritten(volume);
    const { wf, env } = copyEnvOf(root);
    const orch = await import('agent-orchestrator');
    const runtime = await import('agent-runtime');
    const served = await serving(root, fence);
    try {
      const rootLayer = orch.storeRootLayer(env);
      const { journalsPackedAt, keepSteps, taskEntriesWritten, taskStoreOps } = await import('./test/store.ts');
      const finishedFiles = keepSteps(wf, FINISHED_STEPS);
      const openFiles = keepSteps(wf, OPEN_STEPS);
      const ae = path.join(wf, 'engine');
      fs.mkdirSync(path.join(root, 'ae'), { recursive: true });
      await factoryMade(orch, wf, volume);
      const now = Date.now();
      const pass = passOf(served, fence);
      const recordedStats = recordingOf(served, fence);
      const create = (record: { id: string }) =>
        Effect.runPromise(
          Effect.flatMap(orch.RunDoor, (door) => door.runs.create(record as never)).pipe(
            Effect.provide(rootLayer),
          ) as Effect.Effect<unknown>,
        );
      const writing: Writing = {
        asked,
        wf,
        volume,
        now,
        finishedFiles,
        orch,
        rootLayer,
        served,
        create,
        pass,
        recordedStats,
        keepSteps,
        taskEntriesWritten,
      };
      await finishedWritten(writing, progress);
      const read = asked.rounds > 0 ? await roundsSeeded(writing, progress) : null;
      if (asked.finished > 0 || asked.rounds > 0) await marked(runtime, wf, taskStoreOps, progress);
      if (asked.headers > 0) await halfPacked(journalsPackedAt, wf, now - asked.finished * 300_000, progress);
      const open: string[] = [];
      for (let n = 1; n <= asked.open; n++) {
        open.push(openId(n));
        await create(openRecord(openId(n), now - (asked.open - n) * 1000, volume, openFiles));
      }
      progress(`open ${asked.open}`);
      const engine = bytesUnder(ae);
      const sizes = { wf: bytesUnder(wf) - engine, engine, volume: bytesUnder(volume) };
      const record: SeedRecord = {
        commit: commitHere(),
        date: new Date().toISOString(),
        machine: machineNow(),
        counts: { finished: asked.finished, open: asked.open, batch: asked.batch, rounds: asked.rounds, headers: asked.headers },
        rounds: read,
        finished: asked.finished === 0 ? null : { first: finishedId(1), last: finishedId(asked.finished) },
        open,
        seconds: (performance.now() - started) / 1000,
        bytes: { ...sizes, db: bytesUnder(path.join(wf, 'db')), frozen: bytesUnder(path.join(wf, 'frozen')) },
        perFinishedRun:
          asked.finished === 0 ? null : perRun(sizes, asked.finished, finishedRecord(finishedId(1), now, wf, volume, finishedFiles)),
        statsRecords: await statsRecordsOf(wf),
      };
      fs.writeFileSync(path.join(root, 'seed.json'), `${JSON.stringify(record, null, 2)}\n`);
      return record;
    } finally {
      await served.built.runtime.dispose();
    }
  } finally {
    fence.uninstall();
  }
}

/**
 * The runtime's own passes over the seeded journals, so the store holds what a daemon that ran on leaves: its settled tasks, folded,
 * then skipped and marked (`SettledMark`). The orchestrator's pass of a measure answers the runtime's with nothing (`passEngine`), so
 * these are made by an engine of the runtime's own, on a harness that lists no session.
 * @param runtime The runtime's package.
 * @param root The store's root, whose rows hold the tasks and whose `engine` folder holds the bodies.
 * @param taskStoreOps The runtime's journal over the store's rows.
 * @param progress Where a line of progress goes.
 */
async function marked(
  runtime: typeof import('agent-runtime'),
  root: string,
  taskStoreOps: (root: string) => import('agent-runtime').StoreOps,
  progress: (line: string) => void,
) {
  const layer = runtime.Engine.layer({
    root: path.join(root, 'engine'),
    journal: taskStoreOps(root),
    harnesses: { claude: runtime.testOps() },
    defaultHarness: 'claude',
  });
  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const engine = Context.get(yield* Layer.build(layer), runtime.Engine);
        for (let pass = 0; pass < 3; pass++) yield* engine.tick();
      }),
    ),
  );
  progress('settled marks written');
}

/**
 * Run the command on `args`: the exit code.
 * @param args The command's arguments.
 */
export async function main(args: readonly string[]) {
  const asked = seedArgsOf(args, process.env);
  if (typeof asked === 'string') {
    process.stderr.write(`store-measure seed: ${asked}\n`);
    return 2;
  }
  fs.mkdirSync(asked.out, { recursive: true });
  try {
    await seeded(asked, (line) => process.stdout.write(`${line}\n`));
    return 0;
  } catch (err) {
    process.stderr.write(
      `store-measure seed: ${(err as Error).message}. The folder ${asked.out} holds what was written; remove it and run again.\n`,
    );
    return 1;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) process.exit(await main(process.argv.slice(2)));
