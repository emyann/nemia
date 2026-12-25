/**
 * The join (`kind: join`): a node that waits for the runs a split before it started, and passes once each of them succeeded or was
 * released by a person. It runs nothing and files nothing. A pass reads its parts' runs (`joined.verb.ts`) and writes what it saw on the
 * join's record; everything here reads that record. Pure.
 */
import type { JoinedPart, PartsJoined } from '../../contracts/parts-joined.contract.ts';
import type { JoinPart, Run } from '../record/record.ts';
import type { StepSpec } from '../step/step.ts';

/**
 * Whether a step is a join.
 * @param step The step read, or undefined where there is none.
 */
export const isJoin = (step: Partial<Pick<StepSpec, 'kind'>> | undefined) => step?.kind === 'join';

/** The part's own run did not succeed, is over, and nobody released it. A run with no state counts as over, so someone is asked. */
const isStopped = (p: JoinedPart) =>
  p.standing.kind === 'yours' && (p.standing.why === 'missing' || p.state === 'finished' || p.state === null);

const asksItself = (p: JoinedPart) => p.standing.kind !== 'released' && !isStopped(p) && p.state === 'waiting';

/**
 * Where a join stands over its parts, as contracts/parts-joined.contract.ts proves.
 * @param parts Each part its split started, with where a wait on its run stands and that run's state in the list.
 */
export const partsJoined: PartsJoined = (parts) => {
  const stopped = parts.filter(isStopped);
  return {
    kind: parts.every((p) => p.standing.kind === 'released') ? 'joined' : stopped.length > 0 ? 'yours' : 'waiting',
    done: parts.filter((p) => p.standing.kind === 'released' && p.standing.by === 'succeeded').length,
    released: parts.filter((p) => p.standing.kind === 'released' && p.standing.by === 'hand').length,
    of: parts.length,
    stopped: stopped.map((p) => p.run),
    asking: parts.filter(asksItself).map((p) => p.run),
  };
};

/**
 * How far a join is, as `joinCountWords` of `objects` says it: said again here because the package's pure entries load this file and
 * cannot load `objects`; `join.test.ts` holds the two equal.
 * @param standing The parts done, released and in all.
 */
export const joinCount = (standing: { readonly done: number; readonly released: number; readonly of: number }) => {
  if (standing.of === 0) return 'no part';
  return `${standing.done} of ${standing.of} done${standing.released ? `, ${standing.released} released` : ''}`;
};

/**
 * Whether a try of its own run can still bring a part to its end: it failed. A run called off takes no try, and a missing one none either.
 * @param p The part, as the join's record holds it.
 */
export const mendable = (p: JoinPart) => p.standing.kind === 'yours' && p.standing.why === 'failed';

/**
 * What is said of a stopped part: how it ended, and each way on that works. A run called off takes no try, so it can only be released; a
 * run the store has not can be neither, so only calling off the run that waits ends it.
 * @param p The part, as the join's record holds it.
 * @param parent The run whose join waits for it.
 */
const stoppedWords = (p: JoinPart, parent: string) => {
  if (mendable(p))
    return `part ${p.part} failed (${p.run}): mend it with nemia retry ${p.run}, or go on without it with nemia release ${p.run}`;
  return p.standing.kind === 'yours' && p.standing.why === 'missing'
    ? `part ${p.part} is missing: the store has no run ${p.run}, so call this run off with nemia cancel ${parent}`
    : `part ${p.part} was called off (${p.run}): go on without it with nemia release ${p.run}`;
};

/**
 * What is said of a part whose own run waits on a person: its run, and what that run needs.
 * @param p The part, as the join's record holds it.
 */
const askingWords = (p: JoinPart) => `part ${p.part} waits on you itself (${p.run})${p.needs ? `: ${p.needs}` : ''}`;

/**
 * A join's line: how far it is, then each part it asks about, then each part that asks a person itself.
 * @param parts The parts, as the join's record holds them.
 * @param parent The run whose join it is.
 */
export function joinWords(parts: readonly JoinPart[], parent: string) {
  const standing = partsJoined(parts);
  const named = (runs: readonly string[], say: (p: JoinPart) => string) => parts.filter((p) => runs.includes(p.run)).map(say);
  return [joinCount(standing), ...named(standing.stopped, (p) => stoppedWords(p, parent)), ...named(standing.asking, askingWords)].join(
    '; ',
  );
}

/**
 * The joins of a run that wait on their parts: read once by a pass and not passed. None of a run called off, which waits for nothing.
 * @param run The run's record.
 */
export const openJoins = (run: Pick<Run, 'steps' | 'cancelledAt'>) =>
  run.cancelledAt
    ? []
    : Object.entries(run.steps).flatMap(([step, record]) =>
        record.join !== undefined && record.join.passedAt === undefined ? [{ step, join: record.join }] : [],
      );

/**
 * The runs a run's open joins still need: each part none of them has counted as over.
 * @param run The run's record.
 */
export const joinedRuns = (run: Pick<Run, 'steps' | 'cancelledAt'>) => openJoins(run).flatMap(({ join }) => join.parts.map((p) => p.run));

/**
 * What a run says of the join it waits at: of several, the first that asks a person, else the first. Null where none is open.
 * @param run The run's record.
 */
export function joiningOf(run: Pick<Run, 'id' | 'steps' | 'cancelledAt'>) {
  const open = openJoins(run).map(({ step, join }) => ({ step, join, standing: partsJoined(join.parts) }));
  const first = open.find((j) => j.standing.kind === 'yours') ?? open[0];
  if (first === undefined) return null;
  const { step, join, standing } = first;
  const { done, released, of, stopped, asking } = standing;
  return { step, done, released, of, words: joinWords(join.parts, run.id), stopped: [...stopped], asking: [...asking] };
}

/** Whether a part's run is still going, released by a person meanwhile or not: neither over nor missing, though nothing judged it yet. */
const stillGoing = ({ standing, state }: JoinPart) => {
  if (state === 'finished' || (standing.kind === 'released' && standing.by === 'succeeded')) return false;
  return state !== null || standing.kind !== 'yours';
};

/**
 * The runs a cancelled run leaves going: each part its open joins name whose run is not over. Cancelling stops the run alone.
 * @param run The run's record as it stood before it was called off.
 */
export const partsLeftGoing = (run: Pick<Run, 'steps' | 'cancelledAt'>) =>
  openJoins(run).flatMap(({ join }) => join.parts.filter(stillGoing).map((p) => p.run));
