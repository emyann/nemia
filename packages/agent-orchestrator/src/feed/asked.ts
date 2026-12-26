/**
 * What a step's line that waits on a person says of the wait beside its word (`Asked`): what blocks the step, and how much it asks. The
 * line is a pointer to the run: a consumer reads these to choose what to read next, and the run for the rest. Pure.
 */
import type { EventBlocker } from 'objects';
import type { Listing } from '../list/list.ts';

/**
 * What blocks the step, in the order of its checks, absent where nothing does; and how many questions, and how many things only a person
 * can do outside Nemia, it asks now. Each is absent on a line that waits on no person, and on one written before lines said it.
 */
export type Asked = { blockers?: readonly EventBlocker[]; questions?: number; toDo?: number };

/**
 * What the line of a step that waits on a person says of the wait: its counts are the row's, 0 where it asks none.
 * @param row The step's row of the listing.
 * @param blockers What blocks the step, empty where nothing does.
 */
export const askedOf = (row: Pick<Listing['steps'][number], 'asks' | 'asking'>, blockers: readonly EventBlocker[]) =>
  ({
    ...(blockers.length > 0 ? { blockers } : {}),
    questions: row.asks ?? 0,
    toDo: row.asking?.toDo ?? 0,
  }) satisfies Asked;

/**
 * What `said` says of the wait, and nothing else of it: each key it has.
 * @param said What a line, or a word the feed keeps, says.
 */
export const askedIn = ({ blockers, questions, toDo }: Asked) =>
  ({
    ...(blockers === undefined ? {} : { blockers }),
    ...(questions === undefined ? {} : { questions }),
    ...(toDo === undefined ? {} : { toDo }),
  }) satisfies Asked;

/**
 * What blocks, at the end of a line as it is printed: each recommended fix by its name, and the command that says the reason whole, so the
 * line stays one. Empty where nothing blocks.
 * The client prints it in the same words (apps/cli, src/watch/lines.ts), said there again since a pure file loads no value of `objects`.
 * @param blockers What the line says blocks, or undefined where it says none.
 * @param run The id of the run the line is about.
 */
export const blockersLine = (blockers: readonly Pick<EventBlocker, 'remedy'>[] | undefined, run: string) => {
  if (blockers === undefined || blockers.length === 0) return '';
  const fixes = blockers.flatMap(({ remedy }) => (remedy === undefined ? [] : [remedy]));
  return `${fixes.length > 0 ? `  · fix: ${fixes.join(', ')}` : ''}  · in full: nemia decide ${run}`;
};
