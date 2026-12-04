import type { FeedMoveOf, FeedSignal } from '../../contracts/feed-move.contract.ts';
import type { FeedStatus } from './feedStatus.ts';

/**
 * Each signal of the feed's stream: where it moves the status (`to`), whether a cut feed's ending holds it back (`endingHolds`), and
 * whether the page is told of the move always, only where it changes the status, or never.
 */
const FEED_MOVES: Record<FeedSignal, { to: FeedStatus; endingHolds: boolean; says: 'always' | 'on-change' | 'never' }> = {
  begin: { to: 'connecting', endingHolds: false, says: 'always' },
  opened: { to: 'open', endingHolds: false, says: 'on-change' },
  unreadable: { to: 'down', endingHolds: false, says: 'on-change' },
  readable: { to: 'open', endingHolds: true, says: 'on-change' },
  failed: { to: 'down', endingHolds: true, says: 'on-change' },
  stopped: { to: 'connecting', endingHolds: false, says: 'never' },
};

/**
 * Where the feed's status moves on a signal of its stream, and whether the page is told.
 * @param from The status held now.
 * @param signal What the stream tells the feed.
 * @param ending Whether a cut feed's response is ending, its stream about to be replaced.
 */
export const feedMove: FeedMoveOf = (from, signal, ending) => {
  const row = FEED_MOVES[signal];
  if (ending && row.endingHolds) return { to: from, said: false };
  return { to: row.to, said: row.says === 'always' || (row.says === 'on-change' && row.to !== from) };
};
