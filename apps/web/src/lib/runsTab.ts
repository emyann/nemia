/**
 * The tab of the Runs page its address opens, and the address a press on a tab or the label tag's cross writes: pure, and proved by
 * `contracts/runs-tab.contract.ts`.
 */
import type { RunsPlace, RunsTabOf, RunsTabPressed, RunsUnlabelled } from '../../contracts/runs-tab.contract.ts';

/** Whether the address opens Finished: it names it, or holds a trail through the finished runs. */
const opensFinished = (at: RunsPlace) => at.tab === 'finished' || at.older !== undefined;

/**
 * The tab the address opens: Finished where it names it or holds a trail through the finished runs, else In flight.
 * @param at What the page's address says of the list.
 */
export const runsTab: RunsTabOf = (at) => (opensFinished(at) ? 'finished' : 'in-flight');

/**
 * The address a press on a tab writes: the label kept, Finished named, and the trail kept on Finished alone.
 * @param at What the page's address says of the list now.
 * @param tab The tab pressed.
 */
export const runsTabPressed: RunsTabPressed = (at, tab) =>
  tab === 'finished' ? { tab: 'finished', older: at.older, l: at.l } : { tab: undefined, older: undefined, l: at.l };

/**
 * The address the label tag's cross writes: no label, on the first page of the tab that is open.
 * @param at What the page's address says of the list now.
 */
export const runsUnlabelled: RunsUnlabelled = (at) => ({
  tab: opensFinished(at) ? 'finished' : undefined,
  older: undefined,
  l: undefined,
});
