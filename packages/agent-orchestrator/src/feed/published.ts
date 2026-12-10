/**
 * Where an append's lines went in the feed's table, as its writer measured them, and each line with the ids of the rows before and at it,
 * for the live readers in the writer's process (`FeedHub`) to take without reading the table. Pure.
 */
import type { FeedLine } from './feed.ts';

/**
 * A line of the feed as its writer publishes it to the live readers in its process (`FeedHub`): the line, and the id of the row it was
 * written at (`to`), after the row `from`.
 */
export type FeedPublished = { from: number; to: number; line: FeedLine };

/** What an append wrote: its lines, the id of the row of each (`ids`), and the id of the feed's last row before it (`before`). */
export type FeedAppended = { lines: FeedLine[]; ids: number[]; before: number };

/**
 * Each line of an append with the ids it was written at, for the live readers to take without reading the table (`FeedPublished`): each
 * from the row before it to its own. Pure.
 */
export function publishedOf({ lines, ids, before }: FeedAppended) {
  let from = before;
  return lines.flatMap((line, i) => {
    const to = ids[i];
    if (to === undefined) return [];
    const published: FeedPublished = { from, to, line };
    from = to;
    return [published];
  });
}
