/**
 * What the ended runs of a store have announced to go, as the teardown sweep last counted it: the count reads the rows of ended runs, so
 * the sweep makes it, and the readiness read, which a start makes, reads this alone.
 */

/** How many ended runs have folders or transcripts announced to go, what those take, and when the first goes. */
export type ToGo = { readonly runs: number; readonly bytes: number; readonly first: string | null };

const counted = new Map<string, ToGo>();

/**
 * Keep what a sweep counted.
 * @param home The store's root folder.
 * @param toGo What it counted.
 */
export const toGoCounted = (home: string, toGo: ToGo) => void counted.set(home, toGo);

/**
 * What the last sweep counted, or undefined where none has in this process.
 * @param home The store's root folder.
 */
export const toGoOf = (home: string) => counted.get(home);
