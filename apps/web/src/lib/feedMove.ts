import type { FeedMoveOf, FeedSignal } from '../../contracts/feed-move.contract.ts';
import type { FeedStatus } from './feedStatus.ts';

/**
 * Each signal of the feed's stream: where it moves the status (`to`), whether a cut feed's ending holds it back (`endingHolds`), and
 * whether it begins or ends a follower (`bookend`), which reads nothing again.
 */
const FEED_MOVES: Record<FeedSignal, { to: FeedStatus; endingHolds: boolean; bookend: boolean }> = {
  begin: { to: 'connecting', endingHolds: false, bookend: true },
  opened: { to: 'open', endingHolds: false, bookend: false },
  unreadable: { to: 'down', endingHolds: false, bookend: false },
  readable: { to: 'open', endingHolds: true, bookend: false },
  failed: { to: 'down', endingHolds: true, bookend: false },
  stopped: { to: 'connecting', endingHolds: false, bookend: true },
};

/**
 * Where the feed's status moves on a signal of its stream, and whether the page reads its polled queries again: on a change of the
 * status once the feed has been open or down, never on the first open (from `connecting`) nor on a follower's beginning or end.
 * @param from The status held now.
 * @param signal What the stream tells the feed.
 * @param ending Whether a cut feed's response is ending, its stream about to be replaced.
 */
export const feedMove: FeedMoveOf = (from, signal, ending) => {
  const row = FEED_MOVES[signal];
  if (ending && row.endingHolds) return { to: from, reread: false };
  return { to: row.to, reread: !row.bookend && row.to !== from && from !== 'connecting' };
};
