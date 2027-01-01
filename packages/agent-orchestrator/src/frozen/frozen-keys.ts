/**
 * What a run keeps of the frozen store (`contracts/frozen-keep.contract.ts` types each function here): the key of each frozen record a
 * run's record points to, and what the sweep does with each thing it finds in it (`contracts/frozen-sweep.contract.ts`). Pure.
 */
import type { FrozenLetGo } from '../../contracts/frozen-sweep.contract.ts';
import type { FrozenKeysOf, FrozenNamed } from '../../contracts/frozen-keep.contract.ts';
import type { Run } from '../record/record.ts';

/**
 * Where every frozen record is: a row of the `frozen` table, named by the hex of its content. A literal, since the verifier models no call
 * here; `frozen-store.test.ts` holds it to `tableKeyOf`.
 */
const FROZEN_PREFIX = '/registry/frozen/';

/**
 * The key of the frozen record of the content under `hex`.
 * @param hex The hex of the content's digest.
 */
export const frozenKey = (hex: string) => FROZEN_PREFIX + hex;

/** The fields of a run's record that name frozen content. */
type FrozenFields = Pick<
  Run,
  'workflowFiles' | 'carriedFiles' | 'dependencyFiles' | 'frozenHome' | 'agentFiles' | 'stepsFiles' | 'stepFolders' | 'steps'
>;

/**
 * The digests a run's record names, as `frozenKeysOf` reads them. With its agents go the folders its steps hold of their own
 * (`stepFolders`) and the rules their sessions hold (`rulesHeld`).
 * @param run The run, or the fields of it that name frozen content.
 */
const frozenNamedOf = (run: FrozenFields) =>
  ({
    workflow: run.workflowFiles,
    carried: run.carriedFiles,
    dependencies: run.dependencyFiles,
    steps: run.stepsFiles,
    home: run.frozenHome,
    agents: [
      ...Object.values(run.agentFiles ?? {}),
      ...Object.values(run.stepFolders ?? {}).flatMap((own) => [own.workflowFiles ?? [], own.carriedFiles ?? []].flat()),
      ...Object.values(run.steps).flatMap(({ rulesHeld }) => (rulesHeld ? [rulesHeld.files, rulesHeld.refused ?? []].flat() : [])),
    ],
  }) satisfies FrozenNamed;

/**
 * The keys of the frozen records a run's record points to: each digest it names (a key named twice is pointed to once, by the
 * keyspace).
 * @param named The digests the record names (`frozenNamedOf`).
 * @public
 */
export const frozenKeysOf: FrozenKeysOf = (named) => {
  const steps = named.steps === undefined ? [] : [FROZEN_PREFIX + named.steps];
  const fixed = [named.workflow, named.carried, named.dependencies, named.home].flatMap((hex) => (hex === undefined ? [] : [hex]));
  return [...steps, ...[...fixed, ...named.agents].map((hex) => FROZEN_PREFIX + hex)];
};

/**
 * A write of a run's record given the keys of the frozen records it points to (`frozenKeysOf`): the Run door replaces the run's
 * `run_frozen` rows on each write, so every write of the record carries them all.
 * @param write The write, as `create` or `overwrite` makes it.
 * @param run The run whose record it is.
 */
export const pointing = <W extends object>(write: W, run: FrozenFields) => ({ ...write, points: frozenKeysOf(frozenNamedOf(run)) });

/**
 * How long content is kept after it was last kept, named by a run or not: a start writes its content before the run's record that
 * points to it. A day, as the uploads'.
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
