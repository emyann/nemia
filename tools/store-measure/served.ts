/**
 * What the heap, start, warm and seed measures share: the api's serving layer over a copy as the daemon builds it (`serving`), the pass the
 * daemon runs on that app's own engine (`passOf`), Claude Code's config folder and the temp folder held in the copy (`inClaudeConfig`,
 * `inTempDir`), the run list read a page at a time (`listedWithin`) and the tasks counted (`tasksIn`).
 */
import fs from 'node:fs';
import path from 'node:path';
import { Context, Effect, Layer, type Tracer } from 'effect';
import { readOnlyPlace, type Fence } from './fence.ts';
import { passEngine } from './reads.ts';
import { appOver, copyEnvOf, getJson, seatedOn } from './report.ts';

export type Served = Awaited<ReturnType<typeof serving>>;

/**
 * The api's serving layer over the copy at `root`, as the daemon builds it, and the services a measure reads off its context.
 * @param root The folder holding the copy's `wf` and `ae`.
 * @param fence The fence over this process, armed for a read once the copy's token is seated.
 * @param writing Whether the place may write, as the daemon's does: the daemon child's folders are made on the copy, which the fence keeps
 *   the only folder written. Never for a pass over a copy of a real store, whose records name repositories.
 */
export async function serving(root: string, fence: Fence, writing = false) {
  const { wf, env } = copyEnvOf(root);
  const token = await seatedOn(wf);
  fence.arm('read');
  const orch = await import('agent-orchestrator');
  const api = await import('api/app');
  const place = writing ? orch.builtinGitPlace : readOnlyPlace(orch.builtinGitPlace);
  const built = await appOver(api, orch, place, env);
  const context = await built.runtime.runPromise(Effect.context());
  const services = context.mapUnsafe as Map<string, unknown>;
  const engine = services.get('api/Engine') as Record<string, unknown> | undefined;
  const memo = services.get('api/ReadMemo') as ReadMemoShape | undefined;
  const informer = Context.get(context, orch.Informer);
  if (!engine || !memo || !informer)
    throw new Error('the api no longer gives its engine, ReadMemo and informer under these names: read layer.ts of the api');
  return { wf, env, token, orch, place, built, context, engine, memo, informer };
}

type MapLike = { runs: Map<string, unknown> };
type ReadMemoShape = { said: Map<string, unknown>; records: { factories: MapLike; pause: MapLike; step: MapLike } };

export type Item = {
  metadata: { name: string; namespace?: string; creationTimestamp: string; labels?: Record<string, string> };
  status: { status: string };
};

/** One page of the run list: its items, and the word that asks for the next, absent on the last. */
export type Page = { items: Item[]; metadata?: { continue?: string } };

/**
 * Every run of the store, a page at a time: the largest page the api answers (it refuses an answer past its bound), from 500 down, then
 * each page after it by the word the one before gave.
 * @param s The served app whose run list is read.
 */
export async function listedWithin(s: Served) {
  for (const listLimit of [500, 200, 100, 50, 20, 5]) {
    try {
      const items: Item[] = [];
      let page = (await getJson(s.built.app, `/api/runs?limit=${listLimit}`, s.token)) as Page;
      items.push(...page.items);
      while (page.metadata?.continue) {
        const next = `/api/runs?limit=${listLimit}&continue=${encodeURIComponent(page.metadata.continue)}`;
        page = (await getJson(s.built.app, next, s.token)) as Page;
        items.push(...page.items);
      }
      return { listed: { items }, listLimit };
    } catch (err) {
      if (listLimit === 5) throw err;
    }
  }
  throw new Error('no page of the run list was asked');
}

/**
 * Whether the workflows' store `wf` holds the factory `name`.
 * @param wf The copy of the workflows' store, which the read opens as a daemon does, never the store itself.
 * @param name The factory's name.
 */
export async function factoryHeld(wf: string, name: string) {
  const orch = await import('agent-orchestrator');
  const listed = await Effect.runPromise(orch.doorAt(wf, (door) => door.factories.listed()));
  return listed.some((factory) => factory.name === name);
}

/**
 * How many tasks the engine's store holds: the rows of the store's `tasks`, and the journals of the `ae` folder, none where it has none.
 * @param root The folder holding the copy's `wf` and `ae`.
 */
export const tasksIn = async (root: string) => {
  const { taskIdsIn } = await import('./test/store.ts');
  const files = path.join(root, 'ae', 'tasks');
  return (await taskIdsIn(path.join(root, 'wf'))).length + (fs.existsSync(files) ? fs.readdirSync(files).length : 0);
};

/**
 * The pass the daemon runs, once, on the app's own engine, the app's context given, under the fence armed `read`, not `pass`: the pass
 * of the daemon runs each factory's machine checks (`checkRan`, as the api's own reads do), which a fence armed `pass` refuses as any
 * child but git, and `passEngine` already refuses each verb that would start, answer or stop a session. The one read of a server's
 * state, which opens a Claude Code session, fails as the engine fails a refused one, so the pass goes on. A try the pass of the copy
 * has filed is filed again by the next pass, since the pass sees no session running (`passEngine`'s `tick`) as the daemon's would: the
 * engine's refusal of a task filed twice is taken as filed, so the passes after the first go on, and write nothing the first did not.
 * @param s The served app whose engine and context the pass runs on.
 * @param fence The fence whose refusals a verb the pass may not call is kept in.
 * @param tracer Where the pass's spans go, none for the app's own.
 */
export function passOf(s: Served, fence: Fence, tracer?: Tracer.Tracer) {
  const { orch } = s;
  const base = passEngine(s.engine, fence);
  const filed = base.file as (spec: unknown) => Effect.Effect<unknown, { message?: string }>;
  const pe = {
    ...base,
    file: (spec: unknown) => Effect.catch(filed(spec), (err) => (/already filed/.test(err.message ?? '') ? Effect.void : Effect.fail(err))),
    mcpState: () => Effect.fail({ _tag: 'McpStateRefused', message: 'the heap measure opens no Claude Code session to read a server' }),
  };
  const program = orch
    .withProposalsPass(orch.tickRun({ repo: s.wf, verifyRest: false }))
    .pipe(Effect.provide(Layer.merge(orch.PlaceService.layer(s.place), orch.storeConfigLayer(s.env))), Effect.provideContext(s.context));
  const traced = tracer === undefined ? program : Effect.withTracer(program, tracer);
  return () => orch.runWith(pe as never, traced);
}

/**
 * The rows of every run of the store's stats written (`statsRecorded`), once, on the app's own engine as `passOf` gives it: what the seed
 * calls where the daemon's passes would have written the runs it wrote, so a read measured after finds the rows a daemon leaves.
 * @param s The served app whose engine and context the recording runs on.
 * @param fence The fence whose refusals a verb the writing may not call is kept in.
 */
export function recordingOf(s: Served, fence: Fence) {
  const program = s.orch
    .statsRecorded()
    .pipe(
      Effect.provide(Layer.merge(s.orch.PlaceService.layer(s.place), s.orch.storeConfigLayer(s.env))),
      Effect.provideContext(s.context),
    );
  return () => s.orch.runWith(passEngine(s.engine, fence) as never, program);
}

/**
 * `run` with the temp folder (`TMPDIR`, which `os.tmpdir()` reads at each call) at `dir`, made, then as it was.
 * @param dir The folder every temp file of the measure is made in meanwhile: inside the copy, where the fence lets it write.
 * @param run What is measured.
 */
export async function inTempDir<T>(dir: string, run: () => Promise<T>) {
  const was = process.env.TMPDIR;
  fs.mkdirSync(dir, { recursive: true });
  process.env.TMPDIR = dir;
  try {
    return await run();
  } finally {
    if (was === undefined) delete process.env.TMPDIR;
    else process.env.TMPDIR = was;
  }
}

/**
 * `run` with Claude Code's config folder at `dir`, then as it was.
 * @param dir The folder Claude Code's `.claude.json` is read and written in meanwhile.
 * @param run What is measured.
 */
export async function inClaudeConfig<T>(dir: string, run: () => Promise<T>) {
  const was = process.env.CLAUDE_CONFIG_DIR;
  process.env.CLAUDE_CONFIG_DIR = dir;
  try {
    return await run();
  } finally {
    if (was === undefined) delete process.env.CLAUDE_CONFIG_DIR;
    else process.env.CLAUDE_CONFIG_DIR = was;
  }
}
