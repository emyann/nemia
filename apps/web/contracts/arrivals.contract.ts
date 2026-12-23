/**
 * Which of the things that wait on a person newly do (`arrivedOf`, `src/lib/arrivals.ts`), by the board's motion rule (`DESIGN.md`,
 * *Motion*): the one move no one caused is a step that newly waits on the person, once. What already waited when the page first read it
 * is no arrival, so a page opened or loaded again announces nothing; what came since is one for as long as it stays, so a page drawn
 * again meanwhile does not cut its move short; and what left and waits again is one again. The look's `useArrivals` holds what was seen.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** What was seen at the read before: the keys that waited, and those of them that had arrived since the first read. */
export type Seen = { readonly keys: readonly string[]; readonly arrived: readonly string[] };

const arrivedOfSpec = spec<(seen: Seen | null, keys: readonly string[]) => readonly string[]>({
  ensures: {
    firstReadAnnouncesNothing: {
      description: 'What already waits at the first read has not arrived',
      condition: ({ input: [seen], output }) => seen !== null || output.length === 0,
    },
    onlyWhatCame: {
      description: 'What has arrived waits now, and either did not wait at the read before or had arrived by then',
      condition: ({ input: [seen, keys], output }) =>
        seen === null || output.every((key) => keys.includes(key) && (!seen.keys.includes(key) || seen.arrived.includes(key))),
    },
    allThatCame: {
      description: 'Everything that waits now and did not at the read before, or had arrived by then, has arrived',
      condition: ({ input: [seen, keys], output }) =>
        seen === null || keys.every((key) => (seen.keys.includes(key) && !seen.arrived.includes(key)) || output.includes(key)),
    },
  },
});
export type ArrivedOf = Implementation<typeof arrivedOfSpec>;
