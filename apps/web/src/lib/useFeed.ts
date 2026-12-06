import { type QueryClient, useQueryClient } from '@tanstack/react-query';
import { useEffect, useSyncExternalStore } from 'react';
import { feedNow, type FeedSink, filterOf, followFeed, polled, subscribeFeed } from './feed.ts';
import { animationFrames } from './follow.ts';

/** Where the workflow feed is followed; `?after=` a cursor it gave, `?from=end` at the feed's end. */
const FEED_STREAM = '/api/feed/stream';

/**
 * What the feed tells the page, handed to `queryClient`: each key invalidated as `filterOf` says, and the active polled queries read again.
 * @param queryClient The page's query client.
 */
export const feedSinkOf = (queryClient: QueryClient) =>
  ({
    invalidate: (keys) => {
      for (const queryKey of keys) void queryClient.invalidateQueries(filterOf(queryKey));
    },
    reread: () => void queryClient.refetchQueries({ predicate: (query) => polled(query.queryKey), type: 'active' }),
  }) satisfies FeedSink;

/**
 * The workflow feed, followed once a page: the root's, so a navigation inside the board keeps its one stream. Each event invalidates the
 * queries it can change (`keysOf`, each as `filterOf` says), and those the board polls slow to `FALLBACK_MS` while the stream is open
 * (`pace`).
 *
 * Every stream opens at the feed's end (`?from=end`) unless it resumes a cursor the api gave: the board holds no history of the feed, and
 * a replay of the whole of it would read every query it holds once a line.
 *
 * When it goes down, or opens again after a drop, the polled queries that are active are read once: react-query reads a query's
 * `refetchInterval` again only when the query changes, so one read at 5 s would otherwise wait out its old timer, and a read hands it
 * the change; down, it is what the stream may have missed. The first open reads nothing: the page's first reads were made a moment
 * before.
 */
export function useFeed() {
  const queryClient = useQueryClient();
  const status = useSyncExternalStore(subscribeFeed, feedNow);

  useEffect(
    () =>
      followFeed(
        (start) => new EventSource(start === 'end' ? `${FEED_STREAM}?from=end` : `${FEED_STREAM}?after=${encodeURIComponent(start.after)}`),
        feedSinkOf(queryClient),
        animationFrames,
      ),
    [queryClient],
  );

  return status;
}
