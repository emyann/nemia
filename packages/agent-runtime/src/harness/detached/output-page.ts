/**
 * A detached runner's `outputPage`: a page of a stream its worker keeps in a file, read by the window asked and no more, whatever the file
 * holds, since a session kept running writes to it for as long as it runs.
 */
import { Effect } from 'effect';
import fs from 'node:fs';
import { countRead } from '../../core/engine/tally.ts';
import { outputPageIn, outputWindowOf, type OutputPageAsk } from '../../core/index.ts';
import { RunnerError } from '../error.ts';
import type { RunnerOps } from '../seam.ts';

/**
 * The page `ask` asks of what `file` holds, its bytes read counted; `undefined` when there is no such file. Any file that keeps growing is
 * read by it, a caller's own among them (`filePage`, the package's entry).
 * @param file The path of the file.
 * @param ask What the read asks: where from, and the most lines and bytes.
 */
export const filePage = (file: string, ask: OutputPageAsk) => {
  let fd: number;
  try {
    fd = fs.openSync(file, 'r');
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw e;
  }
  try {
    const size = fs.fstatSync(fd).size;
    const { at, length } = outputWindowOf(size, ask);
    const window = Buffer.alloc(length);
    const read = fs.readSync(fd, window, 0, length, at);
    countRead(read);
    return outputPageIn(window.subarray(0, read), at, size, ask);
  } finally {
    fs.closeSync(fd);
  }
};

/**
 * `outputPage` over the files a detached runner keeps its sessions' streams in.
 * @param harness The harness's name, which a read that failed names.
 * @param fileOf The file a session's stream is kept in, by the session's name and the stream.
 */
export const outputPageOf = (harness: string, fileOf: (name: string, stream: 'stdout' | 'stderr') => string) =>
  ((name, stream, ask) =>
    Effect.try({
      try: () => filePage(fileOf(name, stream), ask),
      catch: (cause) => new RunnerError({ verb: 'outputPage', message: `${harness}: ${String(cause)}` }),
    })) satisfies NonNullable<RunnerOps['outputPage']>;
