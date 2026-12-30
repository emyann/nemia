/**
 * How much of the feed the store keeps, and how far it is dropped (`feedFloor`, whose laws `contracts/feed-floor.contract.ts` proves).
 * Pure.
 */
import type { FeedFloorOf, FeedRoom } from '../../contracts/feed-floor.contract.ts';

export type { FeedRoom, FeedSpan } from '../../contracts/feed-floor.contract.ts';

/**
 * How much of the feed is kept: its newest 30,000 lines, about three weeks of a busy store and 20 MB, long enough for a session or a
 * subscription away for a holiday to read on from where it was. And 3,000 more before the next drop, about two days, since each drop
 * writes the whole carried fold again.
 */
export const FEED_ROOM: FeedRoom = { lines: 30_000, slack: 3_000 };

/**
 * The id up to which the feed's lines are dropped now: its floor as it stands while the lines fit their room, else the one that leaves the
 * newest `room.lines`.
 * @param span Where the feed stands: the id of the last line dropped and of the last line written.
 * @param room How much of the feed is kept.
 */
export const feedFloor: FeedFloorOf = (span, room) =>
  span.end - span.floor <= room.lines + room.slack ? span.floor : span.end - room.lines;
