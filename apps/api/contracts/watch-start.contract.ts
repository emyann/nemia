/**
 * Where a watch of a list starts (apps/api, src/watch/watch.ts, `watchStartOf`), from the `resourceVersion` its query asks, Kubernetes'
 * spelling: none asked (absent, or empty) sends the list's state whole, each object ADDED and then a BOOKMARK; one asked starts there and
 * sends no state, so a reader that kept the `resourceVersion` of the last event, BOOKMARK or list it was sent resumes there and loses no
 * change across a restart. Of a list whose objects are the feed's own lines (`follows`, the Event lists) the version is a cursor of the
 * feed, opaque, and the watch follows the feed from it, the word passed on as it was asked; of every other list it is a revision of the
 * keyspace, and the watch replays the changes logged after it (`Keyspace.sinceKind`), then follows the head. A word that is no revision is
 * refused before anything is read, of a list that does not follow the feed.
 *
 * The api reads the asked word as a revision (`version`: a decimal with no sign and no leading zero, as every revision is written, else
 * none) before it asks. Whether the store can start there is asked after: of the feed, the package's `feedCursorRead`
 * (contracts/feed-cursor.contract.ts of agent-orchestrator), a cursor of the feed of before or past its end answered 410 Gone,
 * Kubernetes' expired `resourceVersion`, and a word that is no cursor 400; of the keyspace, its `watchStart`
 * (contracts/keyspace.contract.ts), a revision compacted away answered 410 Gone, and one past the head 400, naming the list's own. Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** Why a watch's `resourceVersion` is refused before anything is read: it names no revision (`not-a-version`, a 400). */
export type WatchStartRefusal = 'not-a-version';

/**
 * Where a watch starts: the list's state whole (`state`), the feed from a cursor (`from`, its `cursor` as asked), the keyspace after a
 * revision (`since`, its `revision`), or refused before anything is read (`refused`, a 400 naming what to send instead).
 */
export type WatchStart =
  | { readonly kind: 'state' }
  | { readonly kind: 'from'; readonly cursor: string }
  | { readonly kind: 'since'; readonly revision: number }
  | { readonly kind: 'refused'; readonly reason: WatchStartRefusal };

/** Whether the watch asked a `resourceVersion`: an empty one asks none, as Kubernetes reads it. */
const asks = (asked: string | undefined) => asked !== undefined && asked !== '';

const watchStartSpec = spec<(asked: string | undefined, follows: boolean, version: number | undefined) => WatchStart>({
  requires: ({ input: [asked, , version] }) => version === undefined || (Number.isSafeInteger(version) && version >= 0 && asks(asked)),
  ensures: {
    noneAskedSendsTheState: {
      description: 'A watch that asks no resourceVersion is sent the list whole, whatever the list',
      condition: ({ input: [asked], output }) => asks(asked) || output.kind === 'state',
    },
    theFeedsListStartsAtTheCursorAsked: {
      description:
        'A watch of a list of the feed’s lines asked a resourceVersion starts at that cursor of the feed, as it was asked, and sends no state',
      condition: ({ input: [asked, follows], output }) => !asks(asked) || !follows || (output.kind === 'from' && output.cursor === asked),
    },
    everyOtherListStartsAfterTheRevisionAsked: {
      description: 'A watch of any other list asked a revision replays the keyspace after that revision and sends no state',
      condition: ({ input: [asked, follows, version], output }) =>
        !asks(asked) || follows || version === undefined || (output.kind === 'since' && output.revision === version),
    },
    aWordThatIsNoRevisionIsRefused: {
      description: 'A resourceVersion that names no revision is refused before anything is read, of a list that does not follow the feed',
      condition: ({ input: [asked, follows, version], output }) =>
        !asks(asked) || follows || version !== undefined || (output.kind === 'refused' && output.reason === 'not-a-version'),
    },
  },
});

/** `watchStartOf`'s type, which `src/watch/watch.ts` takes. */
export type WatchStartOf = Implementation<typeof watchStartSpec>;
