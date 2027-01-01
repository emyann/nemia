/**
 * What the products' tests stand on (`src/store-files/products.test.ts`, `test/products-kills.test.ts`): a store on a real folder, the Run
 * door over its keyspace, files left in its steps' files folders, and the rows a listing made of them.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Effect, Exit, Scope } from 'effect';
import { testEngine } from 'agent-runtime/testing';
import type { ProductState } from 'objects';
import { scratch } from 'test-kit/scratch';
import { keyspaceFile, keyspaceIn, memoryKeyspace, type Keyspace } from '../src/keyspace/keyspace.store.ts';
import { RunId } from '../src/record/record.model.ts';
import { stepTaskId, type Run, type StepRecord } from '../src/record/record.ts';
import { runRecords } from '../src/runs/records.store.ts';
import { runPut } from '../src/runs/rows.store.ts';
import { RunDoor, runDoorChecked } from '../src/runs/runs.store.ts';
import { engineOf, EngineService } from '../src/runtime-client.ts';
import { productsOnce } from '../src/store-files/products.verb.ts';
import { aRun } from './run-walks.ts';

export { keyspaceFile } from '../src/keyspace/keyspace.store.ts';

/** A files folder of a run as its rows hold it: when it was last listed, null while it was not yet, and the files in it. */
type FolderRows = {
  readonly step: string;
  readonly listedAt: string | null;
  readonly products: readonly { path: string; state: ProductState; size: number | null; writtenMs: number | null }[];
};

const ROOT = scratch('wf-products-');
const run = Effect.runPromise;

/** The run a test makes unless it names another. */
export const ID = RunId.read('r-1');

/**
 * The record of `step` at its try `n`, signed off where `signed`: what it named was collected.
 * @param step The step's name.
 * @param signed Whether it signed off.
 * @param at Which try it is, the first unless said, of which run.
 */
export const stepAt = (step: string, signed: boolean, { n = 1, id = ID }: { readonly n?: number; readonly id?: string } = {}) => {
  const task = stepTaskId({ id }, step, n);
  const before = Array.from({ length: n - 1 }, (_, i) => ({ taskId: stepTaskId({ id }, step, i + 1) }));
  return {
    taskId: task,
    workspace: `/w/${task}`,
    ...(signed ? { handedOff: task } : {}),
    ...(before.length > 0 ? { tries: before.map((one) => ({ ...one, cause: 'retries' as const })) } : {}),
  } satisfies StepRecord;
};

/**
 * A run whose steps are `steps`.
 * @param steps The run's steps, by name.
 * @param id The run's id.
 */
export const runOf = (steps: Run['steps'], id: string = ID) => ({ ...aRun(id), id: RunId.read(id), agentFiles: {}, steps }) satisfies Run;

/**
 * A store: its folder, its keyspace and the Run door over `through`, the keyspace itself unless a test stands between them.
 * @param ks The store's keyspace.
 * @param home The store's root folder, a new one unless given.
 * @param through What the door writes through.
 */
export const storeOf = (ks: Keyspace, home = fs.mkdtempSync(path.join(ROOT, 's-')), through: Keyspace = ks) => {
  const door = runDoorChecked(runRecords(home, Effect.succeed(through), Effect.succeed(through)));
  const engine = EngineService.layer(engineOf(testEngine().layer));
  const folder = (step: string, id: string = ID) => path.join(home, 'runs', id, 'artifacts', step);
  const rowsOf = async (id: string) => {
    const rows = await run(
      ks.rows.all<{ step: string; listedAt: string | null; products: string }>(
        `SELECT f.step, f.listed_at AS listedAt, (SELECT json_group_array(json_object('path', p.path, 'state', p.state, 'size', p.size,
             'writtenMs', p.written_ms) ORDER BY p.path) FROM products AS p WHERE p.folder = f.id) AS products
         FROM product_folders AS f JOIN runs AS r ON r.name = f.run AND r.created_revision = f.run_created WHERE f.run = ? ORDER BY f.step`,
        [id],
      ),
    );
    return rows.map((row) => ({ ...row, products: JSON.parse(row.products) as FolderRows['products'] })) satisfies FolderRows[];
  };
  return {
    home,
    ks,
    door,
    folder,
    engine,
    /** The run's files folders that have a row, by step, with the files in each. */
    folders: (id: string = ID) => rowsOf(id),
    /** Files written in a step's files folder, by path. */
    left: (step: string, files: Readonly<Record<string, string>>, id: string = ID) => {
      fs.mkdirSync(folder(step, id), { recursive: true });
      for (const [rel, text] of Object.entries(files)) {
        fs.mkdirSync(path.dirname(path.join(folder(step, id), rel)), { recursive: true });
        fs.writeFileSync(path.join(folder(step, id), rel), text);
      }
    },
    /** The closeout the run wrote of a step, naming `names` in its folder. */
    closed: (step: string, names: readonly string[]) =>
      fs.writeFileSync(
        path.join(folder(step), 'closeout.json'),
        JSON.stringify({ artifacts: [...names.map((name) => ({ path: path.join(folder(step), name) })), { name: 'a value', value: '1' }] }),
      ),
    /** The run over, as the run controller writes it. */
    over: (id: string = ID) => run(ks.within((tx) => runPut(tx, id, 'status', { state: 'finished', open: 0 }))),
    pass: (said?: Map<string, string>) => run(productsOnce(said).pipe(Effect.provideService(RunDoor, door), Effect.provide(engine))),
    /** Each folder with a row: `null` where it was not listed yet, else each path and its state. */
    rows: async (id: string = ID) =>
      Object.fromEntries(
        (await rowsOf(id)).map(({ step, listedAt, products }) => [
          step,
          listedAt === null ? null : Object.fromEntries(products.map((p) => [p.path, p.state])),
        ]),
      ),
  };
};

/** A store as `storeOf` makes it. */
export type Store = ReturnType<typeof storeOf>;

/** A new store over a keyspace in memory. */
export const aStore = async () => storeOf(await run(memoryKeyspace()));

/**
 * What `use` answers over a store whose keyspace is the file under `home`, opened for it and closed after.
 * @param home The store's root folder.
 * @param use What is done with the store.
 */
export const openedAt = async <A>(home: string, use: (s: Store) => Promise<A>) => {
  const scope = Scope.makeUnsafe();
  try {
    return await use(storeOf(await run(keyspaceIn(keyspaceFile(home), scope)), home));
  } finally {
    await run(Scope.close(scope, Exit.void));
  }
};
