/**
 * Where an append's lines went in the feed's file, as its writer measured them, and each line with the bytes it was written at, for
 * the live readers in the writer's process (`FeedHub`) to take without reading the file. Pure.
 */
import type { FeedLine } from './feed.ts';

/**
 * A line of the feed as its writer publishes it to the live readers in its process (`FeedHub`): the line, and the bytes it was written
 * at, from `from` to `to`, the cursor just after its newline.
 */
export type FeedPublished = { from: number; to: number; line: FeedLine };

/**
 * Where an append put its bytes, as its writer measured them (`recordFeed`): the file's size before it (`before`) and after it (`after`),
 * the lines it wrote, and `leading`, the newline it wrote first to end a line a writer died in, or `''`.
 */
export type FeedAppended = { lines: FeedLine[]; before: number; after: number; leading: string };

/**
 * Each line of an append with the bytes it was written at, for the live readers to take without reading the file (`FeedPublished`) — or
 * none, when the file grew by more than the append wrote: another writer appended between the size read before and the one after, and
 * where in that range this append's lines arrived is not known, so nothing is vouched for and a reader reads the file. Pure.
 */
export function publishedOf({ lines, before, after, leading }: FeedAppended) {
  const sized = lines.map((line) => ({ line, size: Buffer.byteLength(`${JSON.stringify(line)}\n`) }));
  const written = Buffer.byteLength(leading) + sized.reduce((a, b) => a + b.size, 0);
  if (after !== before + written) return [];
  let at = before + Buffer.byteLength(leading);
  return sized.map(({ line, size }) => {
    const from = at;
    at += size;
    return { from, to: at, line };
  });
}
