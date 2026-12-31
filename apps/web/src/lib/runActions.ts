import type { ActionableRun, AskedAction, RunActionsOf } from '../../contracts/run-actions.contract.ts';
import { holdable } from './hold.ts';
import { prunable } from './prune.ts';

/** What each asked action's item says, in both menus that offer it: the run page's and the one a right-click opens on a listed run. */
const ACTION_LABEL: Record<AskedAction, string> = {
  remove: 'Remove…',
  lift: 'Lift…',
  hold: 'Hold…',
  prune: 'Prune…',
  labels: 'Edit labels…',
};

/** The statuses of a run that is over, once nothing of it moves. */
const OVER: ReadonlySet<ActionableRun['status']> = new Set(['succeeded', 'failed', 'cancelled'] as const);

/**
 * The run's menu, the one list every surface that offers it reads, in its order: Remove for a try and for a run that is over, Lift while held, else Hold where it can
 * be held, Prune where it would take anything — `Prune its files…` where its worktrees are gone — then Edit labels…, and last the card the
 * run was started from, a link, where it was started from one.
 * @param run the run the menu is on
 */
export const runActionsOf: RunActionsOf = (run: ActionableRun) => [
  ...(run.try || (!run.moving && OVER.has(run.status)) ? [{ key: 'remove' as const, label: ACTION_LABEL.remove }] : []),
  ...(run.holding
    ? [{ key: 'lift' as const, label: ACTION_LABEL.lift }]
    : holdable(run)
      ? [{ key: 'hold' as const, label: ACTION_LABEL.hold }]
      : []),
  ...(prunable(run) ? [{ key: 'prune' as const, label: run.onDisk.worktrees ? ACTION_LABEL.prune : 'Prune its files…' }] : []),
  { key: 'labels' as const, label: ACTION_LABEL.labels },
  ...(run.from ? [{ key: 'card' as const, label: 'Open its card', card: run.from.inbox }] : []),
];
