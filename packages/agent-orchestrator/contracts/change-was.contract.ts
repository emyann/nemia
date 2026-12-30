/**
 * What a watch's change of an object says the object's own record held as of the revision the watch starts after (agent-orchestrator,
 * src/list-watch/kind-watch.ts, `changeWas`): the `was` of a `KindChange`, which the api reads to judge whether a watcher filtered by
 * namespace or labels held the object (`heldBefore`, apps/api/src/watch/watch.ts; a card by `cardHeld`, which parses it).
 *
 * A kind that moved into a table of its own has no Kine rows to read a value as of a revision from: each row of the change log
 * (`changes`) carries what a watch reads of the row as the write found it (`was`: a card's `doc`, a run's namespace and labels, none for
 * a row of any other table, for a create, or for a run with no status that reads).
 * The first change of the object's own row after the revision is the one whose `was` is what the object held at that revision. Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * The first change of an object's own row logged after the revision a watch starts after: the revision the row's life began at
 * (`createRevision`), and what the log kept of the row the write found there (`was`), null where it kept nothing.
 */
export type FirstOwnChange = { readonly createRevision: number; readonly was: string | null };

/** Whether `n` is a whole number from 0 that a double holds exactly, as a revision is. */
const whole = (n: number) => Number.isSafeInteger(n) && n >= 0;

/** Whether the object stood at revision `after`: its own row changed after it, and its life began at or before it. */
const stoodAt = (after: number, first: FirstOwnChange | null) => first !== null && first.createRevision <= after;

const changeWasSpec = spec<(after: number, first: FirstOwnChange | null) => string | null>({
  requires: ({ input: [after, first] }) => whole(after) && (first === null || whole(first.createRevision)),
  ensures: {
    noneExactlyWhereItDidNotStand: {
      description:
        'A change says the object held nothing as of the revision exactly where no own row of it changed since, or its life began after it',
      condition: ({ input: [after, first], output }) => (output === null) === !stoodAt(after, first),
    },
    carriesWhatTheFirstChangeFound: {
      description: 'An object that stood at the revision is said to have held what the first change of its own row after it found there',
      condition: ({ input: [after, first], output }) =>
        !stoodAt(after, first) || first === null || first.was === null || output === first.was,
    },
    emptyWhereTheLogKeptNoValue: {
      description: 'An object that stood at the revision, whose first change after it kept no value, is said to have held the empty text',
      condition: ({ input: [after, first], output }) => !stoodAt(after, first) || first === null || first.was !== null || output === '',
    },
  },
});

/** `changeWas`'s type, which `src/list-watch/kind-watch.ts` takes and `changesOf` asks of each object whose own row changed. */
export type ChangeWasOf = Implementation<typeof changeWasSpec>;
