/**
 * Where the board's feed status moves on each signal of its stream (`feedMove`, src/lib/feedMove.ts): the one move that the feed's one
 * writer, `moveFeed` (src/lib/feed.ts), asks before it writes the page's one copy of the status. A follower begins `connecting`; the
 * stream's open, or the api reading the feed again, is `open`; the api unable to read the feed, or the stream failing, is `down`; a
 * follower stopped leaves the status at rest, `connecting`, telling nobody. While a cut feed's response is ending (its grace, before the
 * stream is opened again from the end), neither the api reading again nor the stream failing moves it: the stream is about to be
 * replaced. The page reads its polled queries again on a move that changes the status once the feed has been followed — open to down,
 * down to open — and never on the first open: the page's first reads were made a moment before, and a read hands each query its new pace
 * only where the pace changes. A follower's beginning and its end read nothing.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { FeedStatus } from '../src/lib/feedStatus.ts';

/**
 * What the stream tells the feed: a follower begins (`begin`), the stream opens (`opened`), the api cannot read the feed
 * (`unreadable`), the api reads it again (`readable`), the stream fails (`failed`, an EventSource's `error`), or the follower stops
 * (`stopped`).
 */
export type FeedSignal = 'begin' | 'opened' | 'unreadable' | 'readable' | 'failed' | 'stopped';

/** Where the status moves (`to`), and whether the page reads its polled queries again on it (`reread`). */
export type FeedMove = { readonly to: FeedStatus; readonly reread: boolean };

/** The signals that a cut feed's ending holds back: the stream they come from is about to be replaced. */
const heldWhileEnding = (signal: FeedSignal) => signal === 'readable' || signal === 'failed';

/** Whether the signal begins or ends a follower, whose saying is its own and not a change of the status. */
const bookend = (signal: FeedSignal) => signal === 'begin' || signal === 'stopped';

const feedMoveSpec = spec<(from: FeedStatus, signal: FeedSignal, ending: boolean) => FeedMove>({
  ensures: {
    beginConnects: {
      description: 'A follower that begins is connecting, whatever status was held',
      condition: ({ input: [, signal], output }) => (signal === 'begin' ? output.to === 'connecting' : true),
    },
    stopRests: {
      description: 'A follower stopped leaves the status at rest, connecting',
      condition: ({ input: [, signal], output }) => (signal === 'stopped' ? output.to === 'connecting' : true),
    },
    openedOpens: {
      description: 'The stream opening makes the feed open',
      condition: ({ input: [, signal], output }) => (signal === 'opened' ? output.to === 'open' : true),
    },
    unreadableIsDown: {
      description: 'The api unable to read the feed makes it down, whether or not a cut feed is ending',
      condition: ({ input: [, signal], output }) => (signal === 'unreadable' ? output.to === 'down' : true),
    },
    readableOpensUnlessEnding: {
      description: 'The api reading the feed again makes it open, unless a cut feed is ending',
      condition: ({ input: [, signal, ending], output }) => (signal === 'readable' && !ending ? output.to === 'open' : true),
    },
    failedIsDownUnlessEnding: {
      description: 'The stream failing makes the feed down, unless a cut feed is ending',
      condition: ({ input: [, signal, ending], output }) => (signal === 'failed' && !ending ? output.to === 'down' : true),
    },
    endingHoldsTheStatus: {
      description:
        'While a cut feed is ending, the api reading again or the stream failing leaves the status where it was, and reads nothing',
      condition: ({ input: [from, signal, ending], output }) =>
        ending && heldWhileEnding(signal) ? output.to === from && !output.reread : true,
    },
    bookendsReadNothing: {
      description: "A follower's beginning and its end read nothing again",
      condition: ({ input: [, signal], output }) => (bookend(signal) ? !output.reread : true),
    },
    firstOpenReadsNothing: {
      description:
        "A move from connecting reads nothing again: the page's first reads were just made, and their pace is already the fast one",
      condition: ({ input: [from], output }) => (from === 'connecting' ? !output.reread : true),
    },
    rereadOnEachChangeOnceFollowed: {
      description:
        'Once the feed has been open or down, a move reads the polled queries again exactly when it changes the status: open to down, down to open',
      condition: ({ input: [from, signal], output }) =>
        bookend(signal) || from === 'connecting' ? true : output.reread === (output.to !== from),
    },
  },
});

/** `feedMove`'s type, which src/lib/feedMove.ts takes. */
export type FeedMoveOf = Implementation<typeof feedMoveSpec>;
