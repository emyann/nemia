/**
 * When the files store's feed is rotated by its size, and where a rotation keeps its history from, proved by
 * `contracts/feed-bound.contract.ts`.
 */
import type { FeedBound } from '../../../contracts/feed-bound.contract.ts';

/**
 * Whether the head, which holds the lines from `span.sealedTo` to `span.end`, is due to be rotated (it holds `fileBytes` or more),
 * and the floor a rotation keeps from: the last floor, or `fileBytes` before the end, whichever is later.
 * @param span Where the feed stands, in cursors.
 * @param fileBytes How much of the feed one file holds.
 */
export const feedBound: FeedBound = (span, fileBytes) => ({
  due: span.end - span.sealedTo >= fileBytes,
  floor: Math.max(span.floor, span.end - fileBytes),
});
