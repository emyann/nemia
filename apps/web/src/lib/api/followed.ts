/**
 * Which earlier read of what a session holds its CPU rate is taken from: the api serves CPU as a running total and keeps no read, so
 * the board keeps the one before as it reads a run or the frame again. Pure, and imports no sibling.
 */
import type { RunStep } from './judged.ts';

/** The shortest time a CPU rate is read over, in ms: the feed may have the board read twice in a second. */
export const WINDOW = 5_000;

/**
 * The time from one read to another, in ms.
 * @param from The earlier read.
 * @param to The later one.
 */
export const between = (from: { at: string }, to: { at: string }) => Date.parse(to.at) - Date.parse(from.at);

/**
 * `steps` as just read, each with the read its CPU rate is taken from (`inUseBefore`): the last one, or the one before it while the last
 * two stand too close to say a rate. None for a step whose session is another one than the last read's, nor
 * where the figures sum other tasks than the last read's did.
 * @param steps The steps as the api just served them.
 * @param was The same run's steps as the board last read them; none on the first read.
 */
export const followed = <S extends Pick<RunStep, 'name' | 'inUse' | 'inUseBefore' | 'taskId' | 'attempts'>>(
  steps: readonly S[],
  was: readonly S[] = [],
) =>
  steps.map((step) => {
    const last = was.find((one) => one.name === step.name);
    const same = last?.taskId === step.taskId && last?.attempts.latest?.startedAt === step.attempts.latest?.startedAt;
    if (!step.inUse || !last?.inUse || !same || step.inUse.tasks.join() !== last.inUse.tasks.join()) return step;
    const older = last.inUseBefore;
    return { ...step, inUseBefore: older && between(older, last.inUse) < WINDOW ? older : last.inUse };
  });
