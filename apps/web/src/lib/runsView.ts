/**
 * How a person reads a factory's runs in flight in this browser, as a list or as a graph: kept through `lib/stored.ts` under a key of
 * each factory's own, since it is one person's choice in one browser and the server keeps nothing of it.
 */
import { readStored, store } from './stored.ts';

/** The two ways to read the runs in flight. */
export type RunsView = 'list' | 'graph';

/** The key a factory's choice is kept under. */
const keyOf = (factory: string) => `nemia:runs-view:${factory}`;

/**
 * The view kept for a factory: the graph where it was picked, the list for anything else.
 * @param factory The factory's name.
 */
export const readRunsView = (factory: string) =>
  readStored<RunsView>(keyOf(factory), (raw) => (raw === 'graph' ? raw : undefined), 'list');

/**
 * Keeps the view picked for a factory.
 * @param factory The factory's name.
 * @param view The view picked.
 */
export const keepRunsView = (factory: string, view: RunsView) => store(keyOf(factory), view);
