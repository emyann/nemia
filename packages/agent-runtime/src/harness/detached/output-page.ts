/**
 * A detached runner's `outputPage`: a page of a stream its worker keeps on disk, read by the window asked and no more, whatever the file
 * holds, since a session kept running writes to it for as long as it runs.
 */
import { Effect } from 'effect';
import { outputPageIn, outputWindowOf, type OutputPageAsk } from '../../core/index.ts';
import { RunnerError } from '../error.ts';
import type { RunnerOps } from '../seam.ts';
import { keptRead, type KeptAt } from './kept-output.ts';

/** The page `ask` asks of the output kept at `kept`; `undefined` when there is none. */
const pageIn = (kept: KeptAt, ask: OutputPageAsk) =>
  keptRead(kept, (held, bytes) => {
    const { at, length } = outputWindowOf(held, ask);
    return outputPageIn(bytes(at, length), at, held, ask);
  });

/**
 * The page `ask` asks of what `file` holds, its bytes read counted; `undefined` when there is no such file. Any file that keeps growing is
 * read by it, a caller's own among them (`filePage`, the package's entry), and no file beside it.
 * @param file The path of the file.
 * @param ask What the read asks: where from, and the most lines and bytes.
 */
export const filePage = (file: string, ask: OutputPageAsk) => pageIn({ file, bounded: false }, ask);

/**
 * `outputPage` over the files a detached runner keeps its sessions' streams in.
 * @param harness The harness's name, which a read that failed names.
 * @param keptAt Where a session's stream is kept, by the session's name and the stream.
 */
export const outputPageOf = (harness: string, keptAt: (name: string, stream: 'stdout' | 'stderr') => KeptAt) =>
  ((name, stream, ask) =>
    Effect.try({
      try: () => pageIn(keptAt(name, stream), ask),
      catch: (cause) => new RunnerError({ verb: 'outputPage', message: `${harness}: ${String(cause)}` }),
    })) satisfies NonNullable<RunnerOps['outputPage']>;
