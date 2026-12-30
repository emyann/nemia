/**
 * The pictures each branch of a run changed, and what a caller that lives long keeps of them (`ChangedMemo`): a page asks for each picture
 * on its own, and the place's report behind a list is several git commands. A verb: it asks the place. It imports nothing of the command
 * table, whose `Kept` holds the memory.
 */
import { Cache, Duration, Effect, Exit } from 'effect';
import type { FilesListed } from '../../contracts/gate-file-asked.contract.ts';
import { branchesOf } from '../object/changed.verb.ts';
import { runFound } from '../runs/runs.store.ts';
import { picturesIn } from './changed-pictures.ts';

/** The most runs whose lists are kept: those read last. */
const RUNS = 32;

/** The pictures each branch of a run changed, as its place last reported them, and why where that is not known. */
type Listed = {
  readonly lists: readonly FilesListed[];
  /** Why a branch is not known, in a sentence: none where every one is. */
  readonly unknown?: string;
  /** Whether the place was not heard, so asking again may answer. */
  readonly unheard: boolean;
};

/**
 * The pictures the run `name` changed, read from its place now: a branch that cannot be read lists none, nor does a run
 * deleted since it was asked for.
 */
const listed = Effect.fnUntraced(function* (name: string) {
  const run = yield* runFound(name);
  if (!run) return { lists: [], unheard: false } satisfies Listed;
  const branches = yield* branchesOf(run);
  if ('unjudged' in branches) return { lists: [], unknown: branches.unjudged, unheard: false } satisfies Listed;
  const lists = branches.flatMap((one) =>
    'error' in one ? [] : [{ base: one.from, head: one.commit, paths: picturesIn(one.files).map(({ path }) => path) }],
  );
  const lost = branches.filter((one) => 'error' in one);
  const why = lost.find((one) => one.why === 'unheard') ?? lost[0];
  return {
    lists,
    ...(why === undefined ? {} : { unknown: why.error }),
    unheard: why?.why === 'unheard',
  } satisfies Listed;
});

/**
 * A memory of the pictures runs changed, holding nothing yet: by run, those of the `RUNS` read last. Reads that come together for one run
 * wait on one report, which is not interrupted by the reader that started it going away; a read that failed is not kept.
 */
export const changedMemo = Effect.fn('changedMemo')(function* () {
  return yield* Cache.makeWith((name: string) => Effect.uninterruptible(listed(name)), {
    capacity: RUNS,
    timeToLive: (exit) => (Exit.isSuccess(exit) ? Duration.infinity : Duration.zero),
    requireServicesAt: 'lookup',
  });
});

/** What `changedMemo` makes: the pictures of each run read lately. */
export type ChangedMemo = Effect.Success<ReturnType<typeof changedMemo>>;
