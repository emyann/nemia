/**
 * What a run's menu offers (`runActionsOf`, src/lib/runActions.ts), the one list both surfaces read: the run page's menu and the menu a
 * right-click opens where the run is listed. First what can be done to the whole run — remove it, lift its hold or hold it, prune
 * what it left on disk — then its labels, edited, each asking its own question once pressed; last the card the run came from, a link.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { RunView } from '../src/lib/api/judged.ts';
import { holdable } from '../src/lib/hold.ts';
import { prunable } from '../src/lib/prune.ts';

/** What of a run its menu is read from. */
export type ActionableRun = Pick<
  RunView,
  'try' | 'holding' | 'id' | 'cancelledAt' | 'holdUntil' | 'status' | 'pruned' | 'place' | 'moving' | 'onDisk' | 'from'
>;

/** An entry that asks its question once pressed: edit the labels, remove the run, lift the hold, hold the run, prune what it left. */
export type AskedAction = 'labels' | 'remove' | 'lift' | 'hold' | 'prune';

/** Every entry's key: the card's link, and the entries that ask. */
export type RunActionKey = 'card' | AskedAction;

/** One entry of the menu: the link to the card the run came from, by the card's name, or an entry that asks. */
export type RunActionEntry =
  | { readonly key: 'card'; readonly label: string; readonly card: string }
  | { readonly key: AskedAction; readonly label: string };

/** Where each key stands in the menu: remove, the hold's one entry, prune, then the labels, and the card last. */
const RANK: Record<RunActionKey, number> = { remove: 0, lift: 1, hold: 1, prune: 2, labels: 3, card: 4 };

/** Whether `entries` holds an entry of `key`. */
const offers = (entries: readonly RunActionEntry[], key: RunActionKey) => entries.some((entry) => entry.key === key);

/** The words of a run that is over: it succeeded, failed or was called off. */
const OVER: readonly ActionableRun['status'][] = ['succeeded', 'failed', 'cancelled'];

/** Whether the run is over: nothing of it moves, and its word says so. */
const over = (run: ActionableRun) => !run.moving && OVER.includes(run.status);

const runActionsSpec = spec<(run: ActionableRun) => readonly RunActionEntry[]>({
  ensures: {
    cardWhereItCameFrom: {
      description: 'The card is offered exactly where the run was started from one',
      condition: ({ input: [run], output }) => offers(output, 'card') === (run.from !== undefined),
    },
    cardIsTheRunsOwn: {
      description: 'The card offered is the one the run was started from',
      condition: ({ input: [run], output }) => output.every((entry) => entry.key !== 'card' || entry.card === run.from?.inbox),
    },
    labelsAlways: {
      description: 'Every run offers its labels to edit',
      condition: ({ output }) => offers(output, 'labels'),
    },
    removeOnceOver: {
      description: 'Remove is offered exactly for a try and for a run that is over',
      condition: ({ input: [run], output }) => offers(output, 'remove') === (run.try !== null || over(run)),
    },
    liftWhileHeld: {
      description: 'Lift is offered exactly while someone holds the run',
      condition: ({ input: [run], output }) => offers(output, 'lift') === (run.holding !== null),
    },
    holdWhereItCanBeHeld: {
      description: 'Hold is offered exactly where the run can be held',
      condition: ({ input: [run], output }) => offers(output, 'hold') === holdable(run),
    },
    pruneWhereSomethingIsLeft: {
      description: 'Prune is offered exactly where the run is over and left something on disk',
      condition: ({ input: [run], output }) => offers(output, 'prune') === prunable(run),
    },
    inTheMenusOrder: {
      description: "Each entry stands after the one before it in the menu's order, so none is offered twice",
      condition: ({ output }) => output.every((entry, i) => i === 0 || RANK[(output.at(i - 1) ?? entry).key] < RANK[entry.key]),
    },
    pruneSaysWhatItTakes: {
      description: "A prune whose run's worktrees are gone says it takes the files",
      condition: ({ input: [run], output }) =>
        output.every((entry) => entry.key !== 'prune' || entry.label === (run.onDisk.worktrees ? 'Prune…' : 'Prune its files…')),
    },
  },
});

/** `runActionsOf`'s type, which src/lib/runActions.ts takes. */
export type RunActionsOf = Implementation<typeof runActionsSpec>;
