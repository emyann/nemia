/**
 * A run of a workflow of sdlc (quick, unless the test names another) in a rendered factory, driven pass by pass on an engine settled by
 * hand (`drivenRun`): each session filed ends
 * with the closeout the test gives its step, and each check ends well unless the test runs it (`checkRun`). For the tests of what a
 * factory's workflow does with what its steps sign off, past what its loaded steps say.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { Effect, Stream } from 'effect';
import { advanceRun, type EngineService, gitPlaceLayer, runWith, START, storeConfigLayer, withProposalsPass } from 'agent-orchestrator';
import { runRecord } from 'agent-orchestrator/testing';
import { gitIn } from './origin.ts';
import { storeEnv } from './template.ts';

/** A task as the engine was handed it, and how it stands. */
type Task = {
  spec: { id: string; brief: string; config?: { command?: readonly string[]; env?: Record<string, string> } };
  phase: string;
  closeout?: unknown;
  exitCode?: number;
};

/** An engine that runs nothing: each task filed waits until `settle` ends it. */
export function board() {
  const tasks = new Map<string, Task>();
  const view = (id: string) => {
    const t = tasks.get(id);
    return {
      id,
      phase: t?.phase ?? 'pending',
      sessionId: t ? 's' : null,
      state: {
        brief: t?.spec.brief ?? '',
        settled: t === undefined || t.phase === 'pending' ? null : t.phase,
        stopRequested: false,
        said: [],
        attempts:
          t !== undefined && t.phase !== 'pending'
            ? [{ n: 1, ended: null, nativeId: id, closeout: t.closeout, exitCode: t.exitCode ?? null, usage: null }]
            : [],
      },
    };
  };
  const e = {
    view: (id: string) => Effect.sync(() => view(id)),
    file: (spec: Task['spec']) =>
      Effect.sync(() => {
        tasks.set(spec.id, { spec, phase: 'pending' });
        return spec.id;
      }),
    stop: () => Effect.void,
    hold: () => Effect.void,
    wall: () => Effect.succeed({ kind: 'walls' }),
    ended: () => Stream.empty,
    look: () => Effect.succeed({ ended: [] }),
    logs: () => Effect.succeed(''),
    output: () => Effect.succeed(''),
    feed: () => Effect.succeed({ entries: [], cursor: 0 }),
    list: (ids?: readonly string[]) =>
      Effect.sync(() => ({ views: (ids ?? [...tasks.keys()]).filter((id) => tasks.has(id)).map(view), unreadable: [] })),
  } as unknown as Parameters<typeof runWith>[0];
  const settle = (id: string, closeout?: object, exitCode = 0) =>
    Object.assign(tasks.get(id) ?? assert.fail(id), { phase: exitCode === 0 ? 'succeeded' : 'failed', closeout, exitCode });
  return { e, tasks, settle };
}

/** Files to write by path, or null to remove. */
export type Files = Readonly<Record<string, string | null>>;

/**
 * `files` written, or removed, in `dir` and committed.
 * @param dir The repository's folder.
 * @param files Each file's text by its path, or null to remove it.
 */
export const commit = (dir: string, files: Files) => {
  for (const [name, text] of Object.entries(files)) {
    const at = path.join(dir, name);
    fs.mkdirSync(path.dirname(at), { recursive: true });
    if (text === null) fs.rmSync(at);
    else fs.writeFileSync(at, text);
  }
  gitIn(dir, 'add', '-A');
  gitIn(dir, 'commit', '-qm', Object.keys(files).join(' '));
};

/**
 * What a test does on a store: a program run over an engine, with the settings of a pass.
 * @param store The store's root.
 * @param e The engine.
 */
export const on =
  (store: string, e: Parameters<typeof runWith>[0]) =>
  <A, E, R>(program: Effect.Effect<A, E, R>) =>
    runWith(
      e,
      withProposalsPass(program).pipe(
        Effect.provide(gitPlaceLayer),
        Effect.provide(storeConfigLayer({ ...storeEnv(path.dirname(store)), WF_VERIFY_REST: '1' })),
      ) as Effect.Effect<A, E, EngineService>,
    );

/** What a step's sessions sign off with, in order: the last one again once each is given. */
type Said = Readonly<Record<string, readonly object[]>>;

/**
 * How a run is started and driven: the step's closeouts, its workflow, the run's labels, and the steps whose checks run as the machinery
 * runs them.
 */
type Driven = {
  readonly said: Said;
  readonly workflow?: string;
  readonly label?: readonly string[];
  readonly checked?: readonly string[];
};

/** Runs a check as it was filed, its command with the environment it was given: its exit. */
const checkRun = ({ config }: Task['spec']) => {
  const [command = '', ...args] = config?.command ?? [];
  const env = { PATH: process.env.PATH ?? '', ...config?.env };
  return spawnSync(command, args, { env, encoding: 'utf8', timeout: 60_000 }).status ?? 1;
};

/**
 * A run of quick, or of `workflow`, in a rendered factory, on a branch its implement commits to, driven by hand. `settled` ends every
 * task filed, pass after
 * pass, until a pass files nothing more: a session's with its step's closeout, a check's well, or with the exit it comes to when run.
 * @param store The store's root.
 * @param name The factory.
 * @param driven What its steps sign off with, its workflow, its labels, and the steps whose checks are run.
 */
export async function drivenRun(store: string, name: string, { said, workflow = 'quick', label = [], checked = [] }: Driven) {
  const { e, tasks, settle } = board();
  const run = on(store, e);
  const { id } = (
    await run(
      START.handler({
        brief: 'change the docs',
        factory: name,
        repo: path.join(store, '..', 'repos', name),
        workflows: path.join(store, 'factories', name, 'tree', 'workflows', workflow),
        label: [...label],
      }),
    )
  ).run;
  const record = () => runRecord(store, id);
  const tick = () => run(advanceRun(record()));
  const filed = (step: string) => record().steps[step]?.taskId ?? null;
  const given: Record<string, number> = {};
  const ended = (taskId: string, spec: Task['spec']) => {
    const step = Object.keys(said).find((one) => filed(one) === taskId);
    if (step !== undefined) {
      const n = (given[step] = (given[step] ?? 0) + 1);
      return settle(taskId, said[step]?.[n - 1] ?? said[step]?.at(-1));
    }
    const runs = checked.some((one) => taskId.startsWith(`${id}-${one}-`));
    return settle(taskId, undefined, runs ? checkRun(spec) : 0);
  };
  const settled = async () => {
    await tick();
    for (let filing = [...tasks]; filing.some(([, t]) => t.phase === 'pending'); filing = [...tasks]) {
      for (const [taskId, { phase, spec }] of filing) if (phase === 'pending') ended(taskId, spec);
      await tick();
    }
  };
  await tick();
  const change = (files: Files) => commit(record().steps.implement?.workspace ?? assert.fail('implement has a workspace'), files);
  const signed = (step: string) => given[step] ?? 0;
  const told = (step: string) => JSON.stringify(tasks.get(filed(step) ?? '')?.spec);
  return { id, run, record, filed, change, settled, signed, told };
}
