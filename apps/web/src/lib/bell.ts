/**
 * The waiting bar's rows, without React: the runs that wait on a person across every factory, as the api answers them, each with its
 * factory, what it waits for, what blocks it and the step it opens at. Pure.
 */
import { judged, type RunRow, type RunView } from './api/judged.ts';
import { stepAnchor } from './asks.ts';
import { namespaceOf } from './factories.ts';
import { byAge, titleOf } from './factory.ts';
import { joinSaid } from './joinSays.ts';
import { sentOf, type Sent } from './sent.ts';

/** What blocks a waiting step, as a row says it: the step, the whole of what went wrong, and the recommended fix's name, null for none. */
export type WaitBlock = { step: string; message: string; fix: string | null };

/**
 * A run the waiting bar lists: its id, its title (`titleOf`), the factory it is in (`namespaceOf`), what it waits for in the package's
 * words, what blocks its waiting steps, the step it opens at (the one waiting at its gate, else the first something blocks, null for a run
 * that waits on a person for anything else), and whether all it waited for is answered and sent, the run not having picked it up yet.
 */
export type BellRow = {
  run: string;
  title: string;
  factory: string;
  waitsFor: string[];
  blocks: WaitBlock[];
  gate: string | null;
  sent: boolean;
};

/** What blocks `run`'s steps now, off their checks: only what can still be acted on (`pressable`), and no step whose answer is `sent`. */
const blocksOf = (run: RunView, sent: readonly Sent[]) =>
  run.steps
    .filter(({ name }) => !sent.some(({ step }) => step === name))
    .flatMap(({ name, check, checks }) =>
      (checks ?? [check]).flatMap((one) =>
        one?.blocker?.pressable ? [{ step: name, message: one.blocker.message, fix: one.blocker.remedies.at(0)?.name ?? null }] : [],
      ),
    ) satisfies WaitBlock[];

/**
 * What `run` waits for, in the package's words: each step as the api asks it (`waitingOnYouWords`), a join by its count and its
 * parts that need the person, since the api's line of it names commands, else each by name; the run it waits on
 * that never lands without a person (`waiting.word`); and the hold only a person lifts (`holding.word`). Not a step whose answer is `sent`.
 */
function waitsForOf(run: RunView, sent: readonly Sent[]) {
  const asked = run.waitingOnYouWords.length ? run.waitingOnYouWords : run.waitingOnYou;
  const steps = asked.flatMap((words, i) => {
    if (sent.some(({ step }) => step === run.waitingOnYou[i])) return [];
    const join = run.steps.find((step) => step.name === run.waitingOnYou[i])?.join;
    return join ? joinSaid(join) : words;
  });
  return [...steps, ...(run.waiting?.waitingOnYou ? [run.waiting.word] : []), ...(run.holding?.waitingOnYou ? [run.holding.word] : [])];
}

/**
 * The runs the api says wait on a person (`waiting`), each as the waiting bar lists it: first each the list could not judge, by its id,
 * its id for its title and nothing said of what it waits for, since nothing of it is judged; then the rest oldest first (`byAge`). Every
 * one of them, and no other: which runs wait is the api's to say, and the board only orders and words them.
 * @param waiting The runs the api says wait on a person, as it lists them.
 */
export const bellRows = (waiting: readonly RunRow[]) =>
  [
    ...waiting
      .filter((run) => !judged(run))
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((run) => ({ run: run.id, title: run.id, factory: namespaceOf(run.factory), waitsFor: [], blocks: [], gate: null, sent: false })),
    ...byAge(waiting.filter(judged)).map((run) => {
      const sent = sentOf(run);
      const waitsFor = waitsForOf(run, sent);
      const blocks = blocksOf(run, sent);
      return {
        run: run.id,
        title: titleOf(run),
        factory: namespaceOf(run.factory),
        waitsFor,
        blocks,
        gate: run.steps.find((step) => step.approve)?.name ?? blocks.at(0)?.step ?? null,
        sent: sent.length > 0 && waitsFor.length === 0,
      };
    }),
  ] satisfies BellRow[] as BellRow[];

/**
 * Where a row of the waiting bar opens its run's page: at the section of the step it opens at (`stepAnchor`), or at its top
 * for a run with none.
 * @param row The row, the step it opens at read, null for none.
 */
export const bellHash = (row: Pick<BellRow, 'gate'>) => (row.gate === null ? undefined : stepAnchor(row.gate));
