/**
 * The feed's cursor, as a reader holds it: opaque text over the id of the `feed` table's row it has read to
 * (`contracts/feed-cursor.contract.ts` proves how it is read back, with what its two spellings are taken as). Pure.
 */
import { cursorWordOf } from './spelling.ts';
import type { FeedSpan } from './floor.ts';
import type { FeedCursorOf } from '../../contracts/feed-cursor.contract.ts';

export type { FeedCursorRead } from '../../contracts/feed-cursor.contract.ts';

/**
 * The cursor handed out after the row `id`.
 * @param id The id of the last row read, 0 before the first.
 */
export const feedCursorText = (id: number) => `f${id}`;

/**
 * A cursor a reader gave, read against where the feed stands: the row it names; `expired` where it is a byte offset of the feed of before,
 * past the end or before the floor, whose lines the feed no longer keeps; or `refused` where it is no cursor.
 * @param text The cursor as the reader gave it.
 * @param span Where the feed stands: the id of the last line dropped and of the last line written.
 */
export const feedCursorRead = (text: string, span: FeedSpan) => feedCursorOf(cursorWordOf(text), span.end, span.floor);

/**
 * A cursor's word, read against the feed's end and its floor: the row it names, `expired` where it is a byte offset of the feed of before,
 * past the end or before the floor, or `refused` where it is no cursor.
 * @param word The cursor as its spelling reads.
 * @param end The id of the feed's last row.
 * @param floor The id of the last line the feed dropped, 0 for none.
 */
export const feedCursorOf: FeedCursorOf = (word, end, floor) => {
  if (word.kind === 'bytes') return { kind: 'expired', end };
  if (word.kind === 'none') return { kind: 'refused' };
  return word.id < floor || word.id > end ? { kind: 'expired', end } : { kind: 'at', id: word.id };
};
