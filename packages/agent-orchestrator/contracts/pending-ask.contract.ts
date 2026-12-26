/**
 * Whether a person's ask of a run still waits for the run to pick it up (agent-orchestrator, src/run-status/pending-ask.ts,
 * `askPends`). A verb writes the ask and answers at once, and the run controller acts on it on a later pass, so between the two the run's
 * observed status says what it said before. An ask is read against that status, and against the run's record, which the pass moves first:
 *
 * - an approval (`approve`), of a gate or of a loop's work as it stands, is kept while it holds, so it pends only while the step still
 *   waits on it, on the try it names;
 * - a try, a round or a merge (`retry`, `round`, `merge`) is spent as its number is filed: it pends until the observed status says that
 *   number, the moment between the record and the status included, so nobody reads the old state again.
 *
 * An ask a person took back, and the recheck a pause leaves for a check it stopped, are never handed to it: the read of the rows leaves
 * them out (src/runs/asks-beside.store.ts).
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { PendingAskAct } from 'objects';

/** A person's ask: its act, the try or the round it names, and whether the run's record has answered it or set it aside. */
export type AskHeldAs = { readonly act: PendingAskAct; readonly n: number; readonly spent: boolean };

/**
 * Where the step an ask names stands: the try, or for a round the round, the observed status says it is on and the run's record says it is
 * on, and whether the observed status says it waits on what the act gives.
 */
export type AskStands = { readonly observed: number; readonly recorded: number; readonly waits: boolean };

/** Whether an act answers the try a step is on, rather than asks for the next. */
const holds = (act: PendingAskAct) => act === 'approve';

const askPendsSpec = spec<(ask: AskHeldAs, stands: AskStands) => boolean>({
  ensures: {
    anApprovalPendsWhileItsTryStillWaits: {
      description: 'An approval pends exactly while it stands and the status still says its own try waits on it',
      condition: ({ input: [ask, stands], output }) =>
        !holds(ask.act) || output === (!ask.spent && ask.n === stands.observed && stands.waits),
    },
    anAskOfWhatIsNextPendsUntilItIsFiled: {
      description: 'A try, a round or a merge asked and not yet filed pends exactly while the status has not reached its number',
      condition: ({ input: [ask, stands], output }) => holds(ask.act) || ask.spent || output === ask.n > stands.observed,
    },
    aFiledAskPendsUntilTheStatusSaysSo: {
      description:
        'A try, a round or a merge the record has filed pends until the status says its number too, so the old state never returns',
      condition: ({ input: [ask, stands], output }) =>
        holds(ask.act) || !ask.spent || !(stands.recorded >= ask.n) || output === ask.n > stands.observed,
    },
    anAskSetAsideUnfiledPendsNoMore: {
      description: 'An ask set aside with its number never filed pends no more',
      condition: ({ input: [ask, stands], output }) => !ask.spent || stands.recorded >= ask.n || !output,
    },
  },
});

/** `askPends`' type, which `src/run-status/pending-ask.ts` takes. */
export type AskPends = Implementation<typeof askPendsSpec>;
