/**
 * The runs a card's work went through (`cardWork`, proved by contracts/card-work.contract.ts): the run started from the card that holds
 * its claim, then each run a workflow node of one of them started, carrying no card of its own, in the order they were made; and the runs
 * that sent the card back (`sentBackBy`), its history. Pure.
 */
import type { CardClaim } from '../../contracts/card-claim.contract.ts';
import type { ReachOf, SentBackByOf, WorkRun } from '../../contracts/card-work.contract.ts';
import { sentBack } from '../runs/card-claim.ts';

/**
 * One step of the work of `card` (proved by contracts/card-work.contract.ts): the runs of `runs` started from it that have not sent it
 * back, and those, carrying no card of their own, started by a run of `found`, in the order `runs` lists them.
 * @param card The card's name.
 * @param runs Every run the store lists, in the order they were made.
 * @param found The ids of the runs the work is already known to have.
 * @public
 */
export const reach: ReachOf = (card, runs, found) =>
  runs
    .filter((r) => (r.card === card && !r.sentBack) || (r.card === null && r.startedBy !== null && found.includes(r.startedBy)))
    .map((r) => r.id);

/**
 * The runs that sent `card` back to the inbox, oldest first (proved by contracts/card-work.contract.ts): its history, beside its work.
 * @param card The card's name.
 * @param runs Every run the store lists, in the order they were made.
 */
export const sentBackBy: SentBackByOf = (card, runs) => runs.filter((r) => r.card === card && r.sentBack).map((r) => r.id);

/**
 * The ids of the runs of `runs` that belong to the work of `card`, in the order `runs` lists them, which is the order they were made
 * (`byCreated`): the runs started from it, then, up to eight runs deep, those a run already found started, carrying no card of their
 * own. A loop of `startedBy` a hand-edited record makes, reaching no run started from the card, belongs to no card.
 * @param card The card's name.
 * @param runs Every run the store lists, as the walk reads them.
 */
export const cardWork = (card: string, runs: readonly WorkRun[]) => {
  const next = (found: readonly string[]) => reach(card, runs, found);
  return next(next(next(next(next(next(next(next([]))))))));
};

/**
 * The runs in the order they were made, those made at the same instant by id: what `cardWork` is asked over. Not proved: it sorts by a
 * comparison the verifier does not read.
 * @param runs The runs to order.
 */
const byCreated = <R extends { readonly id: string; readonly created: number }>(runs: readonly R[]) =>
  [...runs].sort((a, b) => a.created - b.created || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

/** What `workRuns` reads of a run: its id, the card it was started from, the run whose node started it and when it was made. */
export type Worked = {
  readonly id: string;
  readonly from?: { readonly inbox: string } | undefined;
  readonly startedBy?: { readonly run: string } | undefined;
  readonly createdAt?: string;
};

/**
 * Whether a run holds the card it was started from: it has one, and the card's claim does not say it sent the card back.
 * @param run The run: its id and the card it was started from.
 * @param claims The card claims the Run door holds, by card.
 */
export const holdsItsCard = (run: Pick<Worked, 'id' | 'from'>, claims: ReadonlyMap<string, CardClaim>) =>
  run.from !== undefined && !sentBack({ id: run.id, card: run.from.inbox }, claims.get(run.from.inbox) ?? null);

/**
 * The runs `cardWork` may be asked over, once for a pass: those started from a card or by a node, as it reads them, in the order they
 * were made, each with whether it sent its card back, read from the card's claim. A run with neither belongs to no card's work.
 * @param runs The store's runs.
 * @param claims The card claims the Run door holds, by card.
 */
export const workRuns = (runs: readonly Worked[], claims: ReadonlyMap<string, CardClaim>) =>
  byCreated(
    runs
      .filter((r) => r.from !== undefined || r.startedBy !== undefined)
      .map((r) => ({
        id: r.id,
        card: r.from?.inbox ?? null,
        startedBy: r.startedBy?.run ?? null,
        sentBack: sentBack({ id: r.id, card: r.from?.inbox ?? null }, claims.get(r.from?.inbox ?? '') ?? null),
        created: r.createdAt === undefined ? 0 : Date.parse(r.createdAt) || 0,
      })),
  );
