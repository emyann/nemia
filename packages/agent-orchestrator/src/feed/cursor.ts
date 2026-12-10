/**
 * The feed's cursor, as a reader holds it: opaque text over the id of the `feed` table's row it has read to
 * (`contracts/feed-cursor.contract.ts` proves how it is read back, with what its two spellings are taken as). Pure.
 */
import { cursorWordOf } from './spelling.ts';
import type { FeedCursorOf } from '../../contracts/feed-cursor.contract.ts';

export type { FeedCursorRead } from '../../contracts/feed-cursor.contract.ts';

/**
 * The cursor handed out after the row `id`.
 * @param id The id of the last row read, 0 before the first.
 */
export const feedCursorText = (id: number) => `f${id}`;

/**
 * A cursor a reader gave, read against the feed's end: the row it names, `expired` where it is a byte offset of the feed of before or past
 * the end, or `refused` where it is no cursor.
 * @param text The cursor as the reader gave it.
 * @param end The id of the feed's last row.
 */
export const feedCursorRead = (text: string, end: number) => feedCursorOf(cursorWordOf(text), end);

/**
 * A cursor's word, read against the feed's end: the row it names, `expired` where it is a byte offset of the feed of before or past the
 * end, or `refused` where it is no cursor.
 * @param word The cursor as its spelling reads.
 * @param end The id of the feed's last row.
 */
export const feedCursorOf: FeedCursorOf = (word, end) => {
  if (word.kind === 'bytes') return { kind: 'expired', end };
  if (word.kind === 'none') return { kind: 'refused' };
  return word.id > end ? { kind: 'expired', end } : { kind: 'at', id: word.id };
};
