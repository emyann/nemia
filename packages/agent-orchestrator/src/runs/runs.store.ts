/**
 * The Run door: the one way a program reads and writes a run — its record, its claim on the card it was started from, a person's asks of
 * it, and the markers a person keeps beside it (holds, refresh asks, the markers of what `nemia delete runs` forgets) — an Effect service,
 * `RunDoor`,
 * whose methods take a run's id as `RunId` and answer an Effect failing with a refusal. Its shape is the run store's (`RunStore`,
 * `record/record.ts`); the inbox is the Card door's (`src/cards/cards.store.ts`).
 *
 * Two layers of one code: the keyspace (`runRecords`, `records.store.ts`), each method an Effect over the store's SQLite file
 * (`<root>/db/state.db`) with a run's row and the rows beside it (`runs`, `run_asks`, `run_said`, `run_events`, `run_children`,
 * `card_claims`, `run_forgetting`), which the default gives a program at the root it is given (`StoreRoot`); and the memory stand-in
 * (`runDoorMemory`, `memory.store.ts`), the same code over a keyspace in memory, which a test gives its program. No synchronous spelling
 * of the door is left: a caller yields it. Both are checked by `runDoorChecked`, so each write is checked the one way on both: a new
 * run decodes through the model's `Run` (`record/record.model.ts`) with its id as `RunId.OnCreate` checks it, and a run written
 * back through `Run`, its invariants among it — each try named by its step and number, no run waiting on itself — or `Invalid`
 * names the check broken and nothing is written. A record already at a new run's id is `AlreadyExists` (`runTaken`), and so is a
 * run from a card another run from it stands for (`cardStartedTwice`), the claim made in the transaction that makes the run. The walks of
 * `test/run-walks.ts` hold both layers to one table.
 */
import { keptRecords, type RecordMemo } from '../rest/index.ts';
import { Context, Effect, Layer } from 'effect';
import { LIST_PAGE } from 'objects';
import { checked, rootedDoor } from '../door/door.store.ts';
import { walked } from '../door/repository.store.ts';
import { storeKeyspace, storeKeyspaceHeld } from '../keyspace/keyspace.store.ts';
import { Run as RunModel, RunId } from '../record/record.model.ts';
import type { Run, RunStore } from '../record/record.ts';
import { runRecords, type Shape } from './records.store.ts';
import type { RunWhere } from './run-asked.ts';

export { cardStartedTwice, childStartedTwice, runTaken } from './records.store.ts';

/** The run store's groups, as plain synchronous methods: what a test reads a store by (`runsNow`, `testing.ts`). */
export type RunsLayer = RunStore;

/** The Run door's shape: each method of `RunsLayer` answering an Effect, a run's id taken as `RunId`, and `said.handed` (`Shape`). */
export type RunDoorShape = Shape;

/** A run written back: what the model's `Run` refuses of it, its invariants among it. */
const runChecked = checked(RunModel, (run: Run) => ({ words: `run ${run.id}'s record`, kind: 'Run', name: run.id }));

/** A new run's id, as `RunId.OnCreate` checks it: what `runId` mints, never what a stored record only has to read as. */
const idChecked = checked(RunId.OnCreate, (id: string) => ({
  words: `a new run under ${JSON.stringify(id)}`,
  kind: 'Run',
  name: id,
  field: 'metadata.name',
}));

/**
 * The door `door` checked: a new run's and a run written back's checked before the layer writes, and the pass's settle with its record.
 * @param door The Run door's layer over a keyspace, on a file or in memory.
 */
export function runDoorChecked(door: RunDoorShape) {
  return {
    ...door,
    runs: {
      ...door.runs,
      create: (run) =>
        Effect.gen(function* () {
          yield* idChecked(run.id);
          yield* runChecked(run);
          return yield* door.runs.create(run);
        }),
      rewrite: (run) =>
        Effect.gen(function* () {
          yield* runChecked(run);
          return yield* door.runs.rewrite(run);
        }),
      settle: (run, spent) =>
        Effect.gen(function* () {
          if (spent.write) yield* runChecked(run);
          return yield* door.runs.settle(run, spent);
        }),
    },
  } satisfies RunDoorShape;
}

/**
 * The Run door over the keyspace of the store `home`, a person's markers files beside it.
 * @param home The store's root folder.
 */
const keyspaceDoor = (home: string) => runDoorChecked(runRecords(home, storeKeyspace(home), storeKeyspaceHeld(home)));

/**
 * The Run door, as the service a program yields: a reference whose default is rooted (`rootedDoor`) — the door over the keyspace of the
 * store's root the program is given, refused `Invalid` where it was given none — and a test gives `runDoorMemory()`
 * (`docs/architecture.md`, *The Run door*).
 */
export const RunDoor = Context.Reference<RunDoorShape>('agent-orchestrator/RunDoor', {
  defaultValue: () => rootedDoor(keyspaceDoor, 'Run door'),
});

/**
 * The Run door over the keyspace of the store `home`, as a layer: what the default gives at the root a program is given, for one that
 * names it.
 * @param home The store's root folder.
 */
export const runDoorKeyspace = (home: string) => Layer.succeed(RunDoor)(keyspaceDoor(home));

/**
 * What `each` keeps of the runs `where` takes, in the order of their ids, a page of whole runs in memory at a time (`walked`): how work
 * that goes through many runs reads them. It keeps what `each` answers and no run besides.
 * @param where What the runs are narrowed by; every run where it is empty.
 * @param each What is kept of a page's runs.
 * @param how Where a record left out is said, stderr unless given, and whether what is kept so far answers already.
 */
export const walkRuns = <P, E, R>(
  where: RunWhere,
  each: (runs: readonly Run[]) => Effect.Effect<readonly P[], E, R>,
  how: { readonly said?: (line: string) => void; readonly enough?: (kept: readonly P[]) => boolean } = {},
) => Effect.flatMap(RunDoor, (door) => walked((asked) => door.runs.page({ where, ...asked }, how.said), each, how));

/**
 * `walkRuns` for what is read off each run alone.
 * @param where What the runs are narrowed by.
 * @param keep What is kept of one run, none where nothing is.
 * @param said Where a record left out is said, stderr unless given.
 */
export const runsKept = <P>(where: RunWhere, keep: (run: Run) => readonly P[], said?: (line: string) => void) =>
  walkRuns(where, (runs) => Effect.sync(() => runs.flatMap(keep)), said === undefined ? {} : { said });

/**
 * The runs `where` takes by reference (`RunRef`), read off their rows' columns a page at a time, no record read.
 * @param where What the runs are narrowed by.
 */
export const runRefs = (where: RunWhere) =>
  Effect.flatMap(RunDoor, (door) =>
    walked(
      (asked) => door.runs.refs({ where, ...asked }),
      (refs) => Effect.succeed(refs),
      { size: LIST_PAGE.most },
    ),
  );

/**
 * Every run of the store as `project` reads it, off `memo` where one is handed in (`keptRecords`): the store stamped through the door
 * before any record is read (`runs.stamps`), each run whose stamp stands answered from memory, and each other read through the door a
 * page at a time, its projection kept and its record not. With no memo — the command line's reads, and a test's cold read — every
 * record is read so, and nothing is kept past the answer. `verify` says whether each kept projection is judged afresh too
 * (`WF_VERIFY_REST`, the program's `StoreConfig`).
 * @param memo The projections kept from the reads before; undefined where nothing is kept.
 * @param project What each run is read as.
 * @param verify Whether each kept projection is judged afresh too.
 */
export const keptRuns = <P>(memo: RecordMemo<P> | undefined, project: (run: Run) => P, verify: boolean) =>
  Effect.gen(function* () {
    const stamps = yield* (yield* RunDoor).runs.stamps();
    const due = memo === undefined || verify ? undefined : [...stamps].filter(([id, stamp]) => memo.runs.get(id)?.stamp !== stamp);
    const read =
      due?.length === 0
        ? []
        : yield* runsKept(due === undefined ? {} : { among: due.map(([id]) => id) }, (run) => [[run.id, { of: project(run) }] as const]);
    const byId = new Map(read);
    return keptRecords(memo, { stamps, find: (id) => byId.get(id), verify });
  });

/**
 * The run `id` as the Run door finds it among the ids the store lists (`runs.find`), never read by a path made of it: undefined where
 * the store has no such run. What a reader outside the package, which holds the id as a request gave it, finds a run by.
 * @param id The run's id, as a caller gives it.
 */
export const runFound = (id: string) => Effect.flatMap(RunDoor, (door) => door.runs.find(RunId.read(id)));
