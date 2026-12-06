/**
 * Whether a reader that mounts asks the api again for a query's answer (`readsOnMount`, src/lib/api/mounted.ts), as the query's
 * `refetchOnMount`: not where the answer was read a moment ago, as a page's loader reads it just before the page and the frame mount
 * their readers; always where something marked it to be read again (a write, an event of the feed) or where it is older than that moment.
 * React Query asks it only of an answer already stale, and a polled read, an invalidation and a refetch on focus never ask it.
 */
import { type Implementation, spec } from '@emyann/tsverify';

const readsOnMountSpec = spec<(invalidated: boolean, ageMs: number, freshMs: number) => boolean>({
  requires: ({ input: [, ageMs, freshMs] }) => ageMs >= 0 && freshMs > 0,
  ensures: {
    aMarkedAnswerIsReadAgain: {
      description: 'An answer something marked to be read again is read again as a reader mounts, however young it is',
      condition: ({ input: [invalidated], output }) => !invalidated || output,
    },
    aJustReadAnswerIsTaken: {
      description: 'An answer read less than the fresh moment ago, and marked by nothing, is taken as it is: the reader asks nothing',
      condition: ({ input: [invalidated, ageMs, freshMs], output }) => invalidated || ageMs >= freshMs || !output,
    },
    anOlderAnswerIsReadAgain: {
      description: 'An answer read the fresh moment ago or longer is read again as a reader mounts, as every visit reads it',
      condition: ({ input: [, ageMs, freshMs], output }) => ageMs < freshMs || output,
    },
  },
});

/** `readsOnMount`'s type, which src/lib/api/mounted.ts takes. */
export type ReadsOnMount = Implementation<typeof readsOnMountSpec>;
