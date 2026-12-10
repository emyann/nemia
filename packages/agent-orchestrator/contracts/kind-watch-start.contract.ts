/**
 * Where a watch of one kind from a revision starts (agent-orchestrator, src/list-watch/kind-watch.ts, `kindWatchStart`), while the store's
 * kinds move one by one out of Kine's table (`kine`) into tables of their own, each written beside a row of the change log (`changes`)
 * in the write's own transaction, on the one revision counter of the store (`store_revision`).
 *
 * A kind's move copies its live records into its table at the revisions they held, deletes them from Kine and writes the revision the
 * move was made at (`kind_moves`), in one transaction: the change log holds nothing of the kind from before that revision, so a watch of
 * the kind from before it cannot be replayed, and is answered as a watch past compaction is (`gone`, the api's 410), after which the client
 * lists again, as Kubernetes' clients do. A kind that never moved is at revision 0 of `kind_moves` and starts exactly as the store's watch
 * does (`watchStart`, contracts/keyspace.contract.ts). Asked by the watch's replay (`src/list-watch/kind-watch.store.ts`) inside the
 * transaction that read the head, the compacted revision and the kind's move.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { WatchStart } from './keyspace.contract.ts';

/** Whether `n` is a whole number from 0 that a double holds exactly, as a revision is. */
const whole = (n: number) => Number.isSafeInteger(n) && n >= 0;

/** Whether `output` refuses the watch as `refusal` says. */
const refusedAs = (output: WatchStart, refusal: 'gone' | 'ahead') => 'refused' in output && output.refused === refusal;

const kindWatchStartSpec = spec<(from: number, compacted: number, movedAt: number, head: number) => WatchStart>({
  requires: ({ input: [from, compacted, movedAt, head] }) =>
    whole(from) && whole(compacted) && whole(movedAt) && whole(head) && compacted <= head && movedAt <= head,
  ensures: {
    goneBelowCompacted: {
      description: 'A watch of a kind from a revision the store compacted away is refused gone, as the store refuses it',
      condition: ({ input: [from, compacted], output }) => from >= compacted || refusedAs(output, 'gone'),
    },
    goneBeforeItsMove: {
      description:
        'A watch of a kind from a revision before the kind moved into its own table is refused gone: the change log holds nothing of it from before the move',
      condition: ({ input: [from, , movedAt], output }) => from >= movedAt || refusedAs(output, 'gone'),
    },
    goneOnlyWhereNothingIsKept: {
      description: 'A watch of a kind is refused gone only from a revision compacted away or from before the kind moved',
      condition: ({ input: [from, compacted, movedAt], output }) => !refusedAs(output, 'gone') || from < compacted || from < movedAt,
    },
    aheadExactlyPastHead: {
      description: 'A watch of a kind from a revision past the head is refused ahead, and no other is',
      condition: ({ input: [from, , , head], output }) => refusedAs(output, 'ahead') === from > head,
    },
    replaysEverythingAfter: {
      description: 'A watch of a kind that starts replays every change after the revision it asked from, none before it and none skipped',
      condition: ({ input: [from], output }) => !('replayAfter' in output) || output.replayAfter === from,
    },
  },
});

/** `kindWatchStart`'s type, which `src/list-watch/kind-watch.ts` takes and the kind's replay asks before it reads a change. */
export type KindWatchStartOf = Implementation<typeof kindWatchStartSpec>;
