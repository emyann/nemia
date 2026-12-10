/**
 * What a run keeps of the frozen store (`contracts/frozen-keep.contract.ts` types each function here): the key of each frozen record a
 * run's record points to, whether a run is at work, what the conversion does with a run written before the store, and what the sweep does
 * with each thing it finds in it (`contracts/frozen-sweep.contract.ts`). Pure.
 */
import { tableKeyOf } from '../keyspace/index.ts';
import type { FrozenLetGo } from '../../contracts/frozen-sweep.contract.ts';
import type {
  ConversionOf,
  FrozenKeysOf,
  FrozenNamed,
  HomeConversionOf,
  RunAtWork,
  TaskSeen,
} from '../../contracts/frozen-keep.contract.ts';
import type { ShrinkDue } from '../../contracts/frozen-steps.contract.ts';
import type { Run } from '../record/record.ts';

/**
 * Where every frozen record is: a row of the `frozen` table, named by the hex of its content. A literal, since the verifier models no call
 * here; `frozen-store.test.ts` holds it to `tableKeyOf`.
 */
const FROZEN_PREFIX = '/registry/frozen/';

/** The `conversions` row that says every run was converted to the frozen store: written once by the tick, read once per process. */
export const FROZEN_CONVERTED_KEY = tableKeyOf('conversions', '', 'frozen');

/** The key whose value says every record of the store was moved off its inline steps: written once at open, read once per process. */
export const STEPS_CONVERTED_KEY = tableKeyOf('conversions', '', 'steps');

/** The key whose value says every run's own copy of its factory's home was kept in the frozen store: written once by the tick,
 * read once per process. */
export const HOME_CONVERTED_KEY = tableKeyOf('conversions', '', 'home');

/**
 * The key of the frozen record of the content under `hex`.
 * @param hex The hex of the content's digest.
 */
export const frozenKey = (hex: string) => FROZEN_PREFIX + hex;

/**
 * The digests a run's record names, as `frozenKeysOf` reads them: none of its agents where it does not hold `agentFiles`, which is the
 * mark of a record kept in the frozen store.
 * @param run The run, or the fields of it that name frozen content.
 */
const frozenNamedOf = (run: Pick<Run, 'workflowFiles' | 'carriedFiles' | 'dependencyFiles' | 'frozenHome' | 'agentFiles' | 'stepsFiles'>) =>
  ({
    workflow: run.workflowFiles,
    carried: run.carriedFiles,
    dependencies: run.dependencyFiles,
    steps: run.stepsFiles,
    home: run.frozenHome,
    agents: run.agentFiles === undefined ? undefined : Object.values(run.agentFiles),
  }) satisfies FrozenNamed;

/**
 * The keys of the frozen records a run's record points to: each digest it names (a key named twice is pointed to once, by the
 * keyspace): its steps always, and its folders' once its record is converted.
 * Written with a local `agents` read through `?? []`, which tsverify models, where a spread of the narrowed field it does not.
 * @param named The digests the record names (`frozenNamedOf`).
 * @public
 */
export const frozenKeysOf: FrozenKeysOf = (named) => {
  const steps = named.steps === undefined ? [] : [FROZEN_PREFIX + named.steps];
  if (named.agents === undefined) return steps;
  const agents = named.agents ?? [];
  const fixed = [named.workflow, named.carried, named.dependencies, named.home].flatMap((hex) => (hex === undefined ? [] : [hex]));
  return [...steps, ...[...fixed, ...agents].map((hex) => FROZEN_PREFIX + hex)];
};

/**
 * A write of a run's record given the keys of the frozen records it points to (`frozenKeysOf`): the keyspace replaces a key's pointers on
 * each write, so every write of the record carries them all.
 * @param write The write, as `create` or `overwrite` makes it.
 * @param run The run whose record it is.
 */
export const pointing = <W extends object>(
  write: W,
  run: Pick<Run, 'workflowFiles' | 'carriedFiles' | 'dependencyFiles' | 'frozenHome' | 'agentFiles' | 'stepsFiles'>,
) => ({ ...write, points: frozenKeysOf(frozenNamedOf(run)) });

/**
 * Whether a run is at work: any task of it — a step's session or a check, its id the run's then a dash — has not settled.
 * @param run The run's id.
 * @param tasks The tasks the tick read on this pass.
 */
export const runAtWork: RunAtWork = (run, tasks) => tasks.some((t: TaskSeen) => t.id.startsWith(run + '-') && !t.settled);

/**
 * What the conversion does with a run on this pass.
 * @param run Whether the run's record is converted, whether its own copies of before are left, and whether it is at work.
 */
export const conversionOf: ConversionOf = (run) => {
  if (!run.converted) return 'convert';
  if (!run.copiesLeft) return 'none';
  return run.atWork ? 'wait' : 'aside';
};

/**
 * Whether the file of the keyspace is to be rebuilt now (`VACUUM`): once the conversion of the steps is done and the compaction has passed
 * it, and never again.
 * @param store The conversion's head, the revision compacted up to and whether the file was shrunk already.
 * @public
 */
export const shrinkDue: ShrinkDue = (store) => {
  if (store.convertedAt === undefined) return false;
  return store.compacted >= store.convertedAt && !store.shrunk;
};

/**
 * What the home's conversion does with a run on this pass.
 * @param run Whether the run's record names its own copy of its home, whether that folder is left, whether the run is over, and
 * whether it is at work, and whether its record is converted to the store.
 */
export const homeConversionOf: HomeConversionOf = (run) => {
  if (!run.ownCopy && !run.copyLeft) return 'none';
  if (!run.over || run.atWork) return 'wait';
  if (run.ownCopy) return run.storeConverted ? 'convert' : 'wait';
  return 'aside';
};

/**
 * How long content is kept after it was last kept, named by a run or not: a start writes its content before the run's record that
 * points to it. A day, as the File door's.
 */
export const FROZEN_KEPT_FOR = 24 * 60 * 60 * 1000;

/**
 * What the sweep does with one thing it finds in the frozen store: a record past its grace is tried for deletion (the keyspace refuses
 * while a run names it), a folder no record names is removed once past its grace, a folder moved aside at once.
 * @param seen The thing found: a record and when it was last kept, a folder no record names and when it was written, or one moved aside.
 * @param now The time now, in milliseconds.
 * @param keptFor The grace, in milliseconds.
 */
export const frozenLetGo: FrozenLetGo = (seen, now, keptFor) => {
  if (seen.kind === 'aside') return 'remove';
  if (seen.kind === 'record') return now - seen.keptAt >= keptFor ? 'delete' : 'keep';
  return now - seen.writtenAt >= keptFor ? 'remove' : 'keep';
};
