/**
 * The face of `watch/`: a list's route watched (`watchable`), the route it wraps (`Listed`), what a list that follows the feed hands it
 * (`Follow`), and a list asked for some names alone (`NamedList`), which its handler reads in `ListedNames`.
 */
export { ListedNames } from './named.ts';
export { type Follow, type Listed, type NamedList, watchable } from './watch.ts';
