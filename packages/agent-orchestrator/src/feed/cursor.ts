/**
 * The feed's cursor, as a reader holds it: opaque text over the id of the `feed` table's row it has read to
 * (`contracts/feed-cursor.contract.ts`
 * proves both functions). Pure.
 */
import type { FeedCursorReadOf, FeedCursorTextOf } from '../../contracts/feed-cursor.contract.ts';

export type { FeedCursorRead } from '../../contracts/feed-cursor.contract.ts';

/**
 * The cursor handed out after the row `id`.
 * @param id The id of the last row read, 0 before the first.
 */
export const feedCursorText: FeedCursorTextOf = (id) => `f${id}`;

/**
 * A cursor a reader gave, read against the feed's end: the row it names, `expired` where it is a byte offset of the feed of before or past
 * the end, or `refused` where it is no cursor.
 * @param text The cursor as the reader gave it.
 * @param end The id of the feed's last row.
 */
export const feedCursorRead: FeedCursorReadOf = (text, end) => {
  if (/^[0-9]+$/.test(text)) return { kind: 'expired', end };
  const spelled = /^f(0|[1-9][0-9]*)$/.exec(text);
  if (spelled === null) return { kind: 'refused' };
  const id = Number(spelled[1]);
  if (!Number.isSafeInteger(id)) return { kind: 'refused' };
  return id > end ? { kind: 'expired', end } : { kind: 'at', id };
};
