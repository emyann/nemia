/**
 * One step of the runs a card's work went through (agent-orchestrator, src/inbox/card-work.ts, `reach`, which `cardWork` repeats): the run
 * started from the card that has not sent it back — the run that holds its claim (contracts/card-claim.contract.ts, `sentBack`) — then
 * each run a workflow node of one already found started (`startedBy`), carrying no card of its own. A run that sent the card back is no
 * longer its work: it is the card's history (`sentBackBy`), so a card sent back has no work until a run is started from it again. What a
 * card's state, its served `runs`, whether it is started, its waiters' release and `nemia inbox resend` read, worked out on every read and
 * stored nowhere. Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * A run as the walk reads it: its id, the card it was started from (null for none), the run whose workflow node started it (null for a
 * run started any other way), whether it sent its card back (`sentBack`, read from the card's claim; false for a run from no card), and
 * when it was made, in milliseconds.
 */
export type WorkRun = {
  readonly id: string;
  readonly card: string | null;
  readonly startedBy: string | null;
  readonly sentBack: boolean;
  readonly created: number;
};

/** Whether the run was started from the card and still holds it: the root of the card's work. */
const holdsTheCard = (card: string, r: WorkRun) => r.card === card && !r.sentBack;

const reachSpec = spec<(card: string, runs: readonly WorkRun[], found: readonly string[]) => readonly string[]>({
  requires: ({ input: [, runs] }) => runs.every((r, i) => !runs.slice(0, i).some((o) => o.id === r.id)),
  ensures: {
    eachIsARun: {
      description: 'Every run reached is a run the store lists',
      condition: ({ input: [, runs], output }) => output.every((id) => runs.some((r) => r.id === id)),
    },
    startedFromTheCard: {
      description: 'Every run started from the card that has not sent it back is reached',
      condition: ({ input: [card, runs], output }) => runs.every((r) => !holdsTheCard(card, r) || output.includes(r.id)),
    },
    sentBackIsHistory: {
      description: 'A run that sent the card back is not reached: it is the card’s history, not its work',
      condition: ({ input: [card, runs], output }) => runs.every((r) => !(r.card === card && r.sentBack) || !output.includes(r.id)),
    },
    childrenFollow: {
      description: 'A run started by a run already found, carrying no card of its own, is reached',
      condition: ({ input: [, runs, found], output }) =>
        runs.every((r) => r.card !== null || r.startedBy === null || !found.includes(r.startedBy) || output.includes(r.id)),
    },
    onlyItsOwn: {
      description:
        'No run is reached that was not started from the card and holds it, or, carrying no card, started by a run already found',
      condition: ({ input: [card, runs, found], output }) =>
        output.every((id) => {
          const run = runs.find((r) => r.id === id);
          return (
            run !== undefined &&
            (holdsTheCard(card, run) || (run.card === null && run.startedBy !== null && found.includes(run.startedBy)))
          );
        }),
    },
    eachOnce: {
      description: 'Each run is listed once',
      condition: ({ output }) => output.every((id, i) => !output.slice(0, i).includes(id)),
    },
  },
});

/** `reach`'s type, which `src/inbox/card-work.ts` takes: the runs one more step of the card's work reaches, given those already found. */
export type ReachOf = Implementation<typeof reachSpec>;

const sentBackBySpec = spec<(card: string, runs: readonly WorkRun[]) => readonly string[]>({
  requires: ({ input: [, runs] }) => runs.every((r, i) => !runs.slice(0, i).some((o) => o.id === r.id)),
  ensures: {
    everySenderListed: {
      description: 'Every run started from the card that sent it back is listed',
      condition: ({ input: [card, runs], output }) => runs.every((r) => !(r.card === card && r.sentBack) || output.includes(r.id)),
    },
    onlySenders: {
      description: 'Only a run started from the card that sent it back is listed',
      condition: ({ input: [card, runs], output }) =>
        output.every((id) => runs.some((r) => r.id === id && r.card === card && r.sentBack)),
    },
    inTheirOrder: {
      description: 'The runs are listed in the order the store lists them, the order they were made',
      condition: ({ input: [card, runs], output }) => {
        const senders = runs.filter((r) => r.card === card && r.sentBack).map((r) => r.id);
        return output.length === senders.length && output.every((id, i) => senders[i] === id);
      },
    },
  },
});

/**
 * `sentBackBy`'s type, which `src/inbox/card-work.ts` takes: the runs that sent the card back to the inbox, oldest first, which the
 * card serves as its history (`status.sentBackBy`) beside its work.
 */
export type SentBackByOf = Implementation<typeof sentBackBySpec>;
