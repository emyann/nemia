/**
 * What the tests of a delete stand on (`test/forget-keeping.test.ts`, `src/factory/deletion/deletion.test.ts`,
 * `test/factory-deletion-kills.test.ts`): the products' stage over a store on a real folder, whose Run and Factory doors share its
 * keyspace, a factory with runs that left files, and a delete cut after each of its writes.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Effect, Layer } from 'effect';
import { scratch } from 'test-kit/scratch';
import type { StoreConfig } from '../src/config/config.store.ts';
import type { StoreRoot } from '../src/config/root.store.ts';
import { factoryDeletionsOnce } from '../src/factory/deletion/deletion.verb.ts';
import { doorAt, FactoryDoor } from '../src/factory/door/factories.store.ts';
import type { FactoryDoorShape } from '../src/factory/door/layer.store.ts';
import { keyspaceAt, keyspaceFile, type Keyspace } from '../src/keyspace/keyspace.store.ts';
import { finishForgetting } from '../src/forget/forgetting/forgetting.verb.ts';
import { RunId } from '../src/record/record.model.ts';
import { RunDoor } from '../src/runs/runs.store.ts';
import type { EngineService } from '../src/runtime-client.ts';
import type { PlaceService } from '../src/place/place.store.ts';
import { testPlace } from '../testing.ts';
import { configGiven } from './config-given.ts';
import { ID, runOf, stepAt, storeOf } from './products-stage.ts';

export { ID } from './products-stage.ts';

const ROOT = scratch('wf-deletion-');

/** The factory the tests delete. */
export const MILL = 'mill';

/** What a delete is run with. */
type Needs = EngineService | PlaceService | StoreRoot | StoreConfig;

/** Every method of the door's groups answering through `after`, which may never let go. */
const through = (door: FactoryDoorShape, after: <A>(answer: A) => Effect.Effect<A>) =>
  Object.fromEntries(
    Object.entries(door).map(([group, methods]) => [
      group,
      Object.fromEntries(
        Object.entries(methods as unknown as Record<string, (...args: unknown[]) => Effect.Effect<unknown>>).map(([name, method]) => [
          name,
          (...args: unknown[]) => Effect.flatMap(method(...args), after),
        ]),
      ),
    ]),
  ) as unknown as FactoryDoorShape;

/**
 * A new store on a folder of its own.
 * @param engineAt The engine over the store at a root; the stand-in's, which keeps no task, unless given.
 */
export const aDeletionStore = async (engineAt?: (home: string) => Layer.Layer<EngineService>) => {
  const home = fs.mkdtempSync(path.join(ROOT, 's-'));
  const ks = await Effect.runPromise(keyspaceAt(keyspaceFile(home)));
  const s = storeOf(ks, home);
  const place = testPlace().layer;
  const engine = engineAt?.(home) ?? s.engine;
  const door = await Effect.runPromise(doorAt(home, Effect.succeed));
  const given = <A, E>(program: Effect.Effect<A, E, Needs>, at = s.door, factories = door) =>
    program.pipe(
      Effect.provideService(RunDoor, at),
      Effect.provideService(FactoryDoor, factories),
      Effect.provide(Layer.mergeAll(engine, place, configGiven(home, {}))),
    );
  const run = <A, E>(program: Effect.Effect<A, E, Needs>) => Effect.runPromise(given(program));
  return {
    ...s,
    factories: door,
    run,
    /** What `program` fails with, or undefined where it does not. */
    refused: async (program: Effect.Effect<unknown, unknown, Needs>) =>
      run(
        Effect.match(program, {
          onFailure: (err) => err as { _tag: string; message: string; details?: { users?: string[]; causes?: { reason: string }[] } },
          onSuccess: () => undefined,
        }),
      ),
    /** The factory `name` made, with nothing in it. */
    factory: (name = MILL) => run(door.factories.create({ name, volumes: [], workflows: [], hires: {}, schedules: {} })),
    /** The run `id` of `factory` made with two files: over, its one step signed off, or `open`, its step still to be filed. */
    made: async (id: string = ID, { factory, open = false }: { readonly factory?: string; readonly open?: boolean } = {}) => {
      const workflowDir = path.join(home, 'flow');
      fs.mkdirSync(workflowDir, { recursive: true });
      fs.writeFileSync(path.join(workflowDir, 'make.md'), '---\nkind: step\nplace: git\n---\nmake it\n');
      const record = { ...runOf({ make: open ? { taskId: null } : stepAt('make', true, { id }) }, id), workflowDir };
      await run(s.door.runs.create(factory === undefined ? record : { ...record, factory }));
      s.left('make', { 'report.md': 'the report', 'pictures/one.png': 'a picture' }, id);
      s.left('make', { 'closeout.json': '{}' }, id);
      if (!open) await s.over(id);
    },
    /** The passes a daemon makes of what a delete left: the runs' tasks and files, then the factories. */
    passes: () => run(Effect.andThen(finishForgetting(), factoryDeletionsOnce())),
    /** Every file under the run's own folder. */
    onDisk: (id: string = ID) => {
      const at = path.join(home, 'runs', id);
      if (!fs.existsSync(at)) return [];
      return fs
        .readdirSync(at, { recursive: true, encoding: 'utf8' })
        .filter((f) => fs.statSync(path.join(at, f)).isFile())
        .sort();
    },
    /** The files the list says are kept, each by its run and path, of every factory. */
    listed: async (selected: Parameters<typeof s.door.products.paged>[0]['selected'] = {}, factory: string | null = null) =>
      run(s.door.products.paged({ factory, selected }, null, 100)),
    there: async (id: string = ID) => run(s.door.runs.exists(RunId.read(id))),
    /** `program` run by a process gone once its `n`th write is made, by either door: whether it was cut there, else it ran whole. */
    cutAfter: (n: number, program: Effect.Effect<unknown, unknown, Needs>) =>
      new Promise<boolean>((resolve, reject) => {
        let writes = 0;
        const after = <A>(answer: A) =>
          Effect.suspend(() => {
            writes += 1;
            if (writes < n) return Effect.succeed(answer);
            resolve(true);
            return Effect.never;
          });
        const cut: Keyspace = { ...ks, within: (body) => Effect.flatMap(ks.within(body), after) };
        Effect.runPromise(given(program, storeOf(ks, home, cut).door, through(door, after))).then(() => resolve(false), reject);
      }),
  };
};
