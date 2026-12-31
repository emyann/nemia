/**
 * A factory's delete, asked (`factoryDeleted`), read (`factoryDeletion`) and carried out by a sweep of its own
 * (`factoryDeletionSweep`, the loop the daemon forks; `factoryDeletionsOnce`, one pass over every delete under way). The ask writes one
 * row and returns, a factory with no run gone by then; the sweep does the rest. It reads what is left before each step and does the one
 * `factoryDeletionStep` answers: a run called off, a run removed as `nemia delete runs` removes it, the factory's row, its secrets
 * and its folder. A run it cannot remove is written down with why and tried again. A pass cut short leaves a store the next one reads the
 * same way.
 */
import path from 'node:path';
import { type Duration, Effect } from 'effect';
import { productsFateOf, type Actor, type ProductsFate } from 'objects';
import { nemiaWrites } from '../../audit/ledger.store.ts';
import { cancelRun } from '../../cancel/cancel.verb.ts';
import { StoreRoot } from '../../config/root.store.ts';
import { forgetRefusal } from '../../forget/commands.verb.ts';
import { forgetRun } from '../../forget/forget.verb.ts';
import { paced, whyOf } from '../../pace/paced.verb.ts';
import { RUNS_PREFIX, RUNSTATUS_PREFIX } from '../../runs/index.ts';
import { RunDoor } from '../../runs/runs.store.ts';
import { Conflict } from '../../refusal/refusal.ts';
import { tried } from '../../runtime-client.ts';
import { productName } from '../../store-files/product-list.store.ts';
import { SecretDoor } from '../../secret/secret.store.ts';
import { FactoryDoor, refuseName } from '../door/factories.store.ts';
import { FactoryName } from '../factory.model.ts';
import { removeInstructionFolder } from '../instruction.store.ts';
import { factoryDeletionStep } from './deletion.ts';
import { FACTORY_DELETIONS_PREFIX, type DeletionAsk, type FactoryLeft } from './deletion.store.ts';

/** The sweep's backstop: a run that settled in another process, or one whose removal was refused, is tried again within this. */
const DELETION_EVERY = '1 minute' satisfies Duration.Input;

/** The most runs one pass removes: the next pass follows at once, and what else the daemon does goes between. */
export const REMOVED_A_PASS = 8;

/**
 * How the delete of a factory stands, one under way or the last one of the name; `NotFound` where none was asked.
 * @param factory The factory's name.
 */
export const factoryDeletion = Effect.fn('factoryDeletion')(function* (factory: string) {
  yield* tried(() => refuseName(factory, 'rm'));
  return yield* (yield* FactoryDoor).deletions.read(FactoryName.read(factory));
});

/** The files kept of runs of the factory deleted before it, removed for good. */
const earlierRemoved = Effect.fnUntraced(function* (factory: string) {
  const { products } = yield* RunDoor;
  const asked = { factory, selected: { owner: 'removed' } } as const;
  for (let page = yield* products.paged(asked, null, 100); page.length > 0; page = yield* products.paged(asked, null, 100))
    for (const row of page) yield* products.remove(productName(row));
});

/**
 * The run `run` removed once its sessions have ended, with its files as the delete says, or the refusal why not; the transcripts it left,
 * which only an ended session's are known of.
 */
const runRemoved = Effect.fnUntraced(function* (run: string, products: ProductsFate) {
  const forgot = yield* forgetRun(run, { products, onceSettled: true });
  const refused = forgetRefusal(forgot);
  if (refused !== null && refused._tag !== 'NotFound') return yield* Effect.fail(refused);
  const left = forgot.engine?.transcripts.left ?? [];
  return { left: left.length, folders: left.map((one) => path.dirname(one.path)) };
});

/** The run `run` called off for who asked; failing where it is over already and only its judging is waited for, so the pass goes on. */
const runCancelled = Effect.fnUntraced(function* (run: string, by: Actor | undefined) {
  const { plan } = yield* cancelRun(run, by);
  if (plan.kind === 'finished')
    return yield* Effect.fail(new Conflict({ message: 'it is over, and is about to be judged so', details: { kind: 'Run', name: run } }));
});

/** What a pass has tried of one factory: the runs it could do no more for, each with why, and whether what is outside the rows is gone. */
type Passed = { readonly refused: Map<string, string>; removed: number; cleared: boolean };

/** What is left, as `factoryDeletionStep` is told it, with the run each step on a run would take. */
const leftOf = ({ deletion, factoryThere, unfinished, finished, count }: FactoryLeft, { refused, cleared }: Passed) => {
  const uncancelled = unfinished.find(({ run, cancelled }) => !cancelled && !refused.has(run))?.run;
  const removable = finished.find((run) => !refused.has(run));
  const waitedOn = count > 0;
  return {
    uncancelled,
    removable,
    step: factoryDeletionStep({
      cancelRuns: deletion.cancelRuns,
      uncancelled: uncancelled !== undefined,
      removable: removable !== undefined,
      waitedOn,
      factoryThere,
      leftovers: !cleared,
    }),
  };
};

/**
 * What a factory keeps outside its rows taken away, its secrets then its folder: a second call finds nothing.
 * @param factory The factory's name, whose row is gone.
 */
export const factoryCleared = Effect.fnUntraced(function* (factory: string) {
  const home = yield* StoreRoot;
  yield* (yield* SecretDoor).secrets.removeAll(factory);
  yield* nemiaWrites(
    home,
    factory,
    tried(() => removeInstructionFolder(home, factory)),
  );
});

/** `effect`, of the run `run`, a failure of it written among those the pass could do no more for. */
const orRefused = <A, E, R>(passed: Passed, run: string, effect: Effect.Effect<A, E, R>) =>
  Effect.catchCause(effect, (cause) => Effect.sync(() => void passed.refused.set(run, whyOf(cause))));

/** The run `run` removed as one of the pass's share, the transcripts it left written on the factory's deletion. */
const shareRemoved = Effect.fnUntraced(function* (name: FactoryName, run: string, products: ProductsFate, passed: Passed) {
  passed.removed += 1;
  const left = yield* orRefused(passed, run, runRemoved(run, products));
  if (left !== undefined && left.left > 0) yield* (yield* FactoryDoor).deletions.learned(name, { transcripts: left });
});

/** The factory's row removed, the files kept of runs deleted before it gone first where the delete removes them. */
const rowRemoved = Effect.fnUntraced(function* (name: FactoryName, products: ProductsFate) {
  if (products === 'delete') yield* earlierRemoved(name);
  yield* (yield* FactoryDoor).factories.remove(name);
});

/** What a pass that can do no more for a factory leaves written: its delete over, or each run it waits on with why. */
const stopped = Effect.fnUntraced(function* (name: FactoryName, over: boolean, passed: Passed) {
  const { deletions } = yield* FactoryDoor;
  yield* over ? deletions.over(name) : deletions.learned(name, { waiting: [...passed.refused].map(([run, why]) => ({ run, why })) });
});

/** One factory's delete carried as far as this pass can: whether it stopped only for having removed its share. */
const deletedOnce = Effect.fn('factoryDeletedOnce')(function* (factory: string) {
  const name = FactoryName.read(factory);
  const { deletions } = yield* FactoryDoor;
  const passed: Passed = { refused: new Map(), removed: 0, cleared: false };
  for (;;) {
    const read = yield* deletions.left(name, passed.refused.size + 1);
    if (read === undefined) return false;
    const { step, uncancelled, removable } = leftOf(read, passed);
    const { askedBy, products } = read.deletion;
    if (uncancelled !== undefined && step === 'cancelRun') yield* orRefused(passed, uncancelled, runCancelled(uncancelled, askedBy));
    else if (removable !== undefined && step === 'removeRun') {
      if (passed.removed === REMOVED_A_PASS) return true;
      yield* shareRemoved(name, removable, products, passed);
    } else if (step === 'removeFactory') yield* rowRemoved(name, products);
    else if (step === 'clear') {
      yield* factoryCleared(name);
      passed.cleared = true;
    } else {
      yield* stopped(name, step === 'done', passed);
      return false;
    }
    yield* Effect.yieldNow;
  }
});

/** One factory's delete carried on (`deletedOnce`), a failure of it said and written on the deletion: the next pass goes on with it. */
const carriedOn = (factory: string) =>
  deletedOnce(factory).pipe(
    Effect.catchCause((cause) =>
      Effect.gen(function* () {
        yield* Effect.logWarning(`the delete of the factory ${factory} stopped, and goes on by itself: ${whyOf(cause)}`);
        const { deletions } = yield* FactoryDoor;
        yield* Effect.ignoreCause(deletions.learned(FactoryName.read(factory), { message: whyOf(cause) }));
        return false;
      }),
    ),
  );

/**
 * `nemia delete factories/<name>`: the delete asked, and how it stands; refused where the name is no factory's, for the default factory,
 * and while a run is not finished unless `cancelRuns`. A factory with no run is carried through here, by the sweep's own steps, so it is
 * gone in the answer; every other is the sweep's.
 * @param factory The factory's name.
 * @param ask What becomes of the files its runs' steps produced (kept where nothing is said), whether its unfinished runs are cancelled
 *   first, and who asks.
 */
export const factoryDeleted = Effect.fn('factoryDeleted')(function* (
  factory: string,
  ask: Omit<DeletionAsk, 'products'> & { readonly products?: ProductsFate },
) {
  yield* tried(() => refuseName(factory, 'rm'));
  const { deletions } = yield* FactoryDoor;
  const name = FactoryName.read(factory);
  const asked = yield* deletions.ask(name, { ...ask, products: productsFateOf('Factory', ask.products ?? null) });
  if (asked.runs.left > 0) return asked;
  yield* carriedOn(factory);
  return yield* deletions.read(name);
});

/**
 * One pass: every delete under way, in turn, each as far as it goes. One that fails is said and stops no other. Answers whether a delete
 * has more runs to remove at once.
 */
export const factoryDeletionsOnce = Effect.fn('factoryDeletionsOnce')(function* () {
  let more = false;
  for (const { factory } of yield* (yield* FactoryDoor).deletions.underway()) more = (yield* carriedOn(factory)) || more;
  return more;
});

/**
 * The sweep for as long as the daemon runs: a pass woken by an ask, or by a run that moved, and again at once while runs are left to go.
 */
export const factoryDeletionSweep = () =>
  paced(() => factoryDeletionsOnce(), {
    every: DELETION_EVERY,
    wakes: { under: [FACTORY_DELETIONS_PREFIX, RUNS_PREFIX, RUNSTATUS_PREFIX] },
    again: (more) => more,
    words: 'The factories being deleted could not be read this sweep',
  });
