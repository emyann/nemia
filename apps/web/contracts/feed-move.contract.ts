/**
 * Where the board's feed status moves on each signal of its stream (`feedMove`, src/lib/feedMove.ts): the one move that the feed's one
 * writer, `moveFeed` (src/lib/feed.ts), asks before it writes the page's one copy of the status. A follower begins `connecting`; the
 * stream's open, or the api reading the feed again, is `open`; the api unable to read the feed, or the stream failing, is `down`; a
 * follower stopped leaves the status at rest, `connecting`, telling nobody. While a cut feed's response is ending (its grace, before the
 * stream is opened again from the end), neither the api reading again nor the stream failing moves it: the stream is about to be
 * replaced. A move is said to the page when it changes the status, and a follower that begins says where it starts, whatever was held.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { FeedStatus } from '../src/lib/feedStatus.ts';

/**
 * What the stream tells the feed: a follower begins (`begin`), the stream opens (`opened`), the api cannot read the feed
 * (`unreadable`), the api reads it again (`readable`), the stream fails (`failed`, an EventSource's `error`), or the follower stops
 * (`stopped`).
 */
export type FeedSignal = 'begin' | 'opened' | 'unreadable' | 'readable' | 'failed' | 'stopped';

/** Where the status moves (`to`), and whether the page is told of it (`said`). */
export type FeedMove = { readonly to: FeedStatus; readonly said: boolean };

/** The signals that a cut feed's ending holds back: the stream they come from is about to be replaced. */
const heldWhileEnding = (signal: FeedSignal) => signal === 'readable' || signal === 'failed';

/** Whether the signal begins or ends a follower, whose saying is its own and not a change of the status. */
const bookend = (signal: FeedSignal) => signal === 'begin' || signal === 'stopped';

const feedMoveSpec = spec<(from: FeedStatus, signal: FeedSignal, ending: boolean) => FeedMove>({
  ensures: {
    beginConnectsAndSays: {
      description: 'A follower that begins is connecting, and says so to its page whatever status was held',
      condition: ({ input: [, signal], output }) => (signal === 'begin' ? output.to === 'connecting' && output.said : true),
    },
    stopRestsUntold: {
      description: 'A follower stopped leaves the status at rest, connecting, and tells nobody',
      condition: ({ input: [, signal], output }) => (signal === 'stopped' ? output.to === 'connecting' && !output.said : true),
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
      description: 'While a cut feed is ending, the api reading again or the stream failing leaves the status where it was, untold',
      condition: ({ input: [from, signal, ending], output }) =>
        ending && heldWhileEnding(signal) ? output.to === from && !output.said : true,
    },
    saidExactlyOnChange: {
      description: "Between a follower's beginning and its end, the page is told of a move exactly when it changes the status",
      condition: ({ input: [from, signal], output }) => (bookend(signal) ? true : output.said === (output.to !== from)),
    },
  },
});

/** `feedMove`'s type, which src/lib/feedMove.ts takes. */
export type FeedMoveOf = Implementation<typeof feedMoveSpec>;
