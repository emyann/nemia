/**
 * The waiting bar's rows, without React: the runs that wait on a person across every factory, as the api answers them, each with its
 * factory, what it waits for and the step at whose gate it waits. Pure.
 */
import { judged, type RunRow, type RunView } from './api/judged.ts';
import { stepAnchor } from './asks.ts';
import { namespaceOf } from './factories.ts';
import { byAge, titleOf } from './factory.ts';
import { joinSaid } from './joinSays.ts';
import { sentOf, type Sent } from './sent.ts';

/**
 * A run the waiting bar lists: its id, its title (`titleOf`), the factory it is in (`namespaceOf`), what it waits for in the package's
 * words, the step waiting at its gate, null for a run that waits on a person for anything else, and whether all it waited for is
 * answered and sent, the run not having picked it up yet.
 */
export type BellRow = { run: string; title: string; factory: string; waitsFor: string[]; gate: string | null; sent: boolean };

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
      .map((run) => ({ run: run.id, title: run.id, factory: namespaceOf(run.factory), waitsFor: [], gate: null, sent: false })),
    ...byAge(waiting.filter(judged)).map((run) => {
      const sent = sentOf(run);
      const waitsFor = waitsForOf(run, sent);
      return {
        run: run.id,
        title: titleOf(run),
        factory: namespaceOf(run.factory),
        waitsFor,
        gate: run.steps.find((step) => step.approve)?.name ?? null,
        sent: sent.length > 0 && waitsFor.length === 0,
      };
    }),
  ] satisfies BellRow[] as BellRow[];

/**
 * Where a row of the waiting bar opens its run's page: at its gate's step section (`stepAnchor`), or at its top for a run at no gate.
 * @param row The row, its gate's step read, null for a run at no gate.
 */
export const bellHash = (row: Pick<BellRow, 'gate'>) => (row.gate === null ? undefined : stepAnchor(row.gate));
