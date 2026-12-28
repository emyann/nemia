/**
 * The stream of a watch, and how it says that it failed (`watchStreamed`), for both loops of `watch.ts`: whatever the loop fails with
 * once the stream has begun is sent as one ERROR carrying a `Status`, the last frame before the stream closes, as Kubernetes does. A
 * failure the loop foresees is a `WatchRefused`, its Status the one the same refusal answers before a stream; a refusal thrown is said by
 * the api's one map (`refusedAs`); anything else is an `InternalError`, said on stderr too, as `answerError` (app.ts) answers it. None is
 * sent where the reader is gone, nor where the loop's fiber was interrupted, as an api that shuts down does: that stream just ends.
 *
 * It catches inside the stream's callback: Hono only logs what a callback throws, and its `onError` writes a frame of its own besides.
 */
import type { Context as RequestContext } from 'hono';
import { streamSSE } from 'hono/streaming';
import { Cause, Data, Exit, Option, Schema } from 'effect';
import { InternalError, Status } from 'objects';
import type { ApiEnv } from '../layer.ts';
import { refusedAs, statusOfRefused } from '../objects/refused.ts';
import { errorFrameOf } from './frames.ts';

/** What sends one frame of a stream. */
export type Write = (frame: { data: string }) => Promise<void>;

/** A watch refused once its stream has begun, by its list or by the replay of its revisions, which ends the stream with its Status. */
export class WatchRefused extends Data.TaggedError('WatchRefused')<{ readonly status: Status }> {}

/** A refused answer's body as the Status it is, or none. */
const statusIn = Schema.decodeUnknownOption(Schema.fromJsonString(Status));

/**
 * The Status of a list's refused answer: its body's, or an `InternalError` naming the status answered where the body is none.
 * @param answer The answer, its body not read yet.
 */
export const statusAnswered = async (answer: Response) =>
  Option.getOrElse(statusIn(await answer.text()), () =>
    statusOfRefused(
      new InternalError({
        message: `the list this watch reads answered ${answer.status} and no reason: open the watch again, and read the api's log if it ends so again`,
      }),
    ),
  );

/**
 * Takes how a watch's effect ended: nothing where it ended well or was interrupted, else what it failed with, thrown.
 * @param exit How the effect ended.
 */
export const exitTaken = (exit: Exit.Exit<unknown, unknown>) => {
  if (Exit.isSuccess(exit) || Cause.hasInterruptsOnly(exit.cause)) return;
  throw Cause.squash(exit.cause);
};

/** The Status of what a watch's work threw. */
const statusOfThrown = (err: unknown) => {
  if (err instanceof WatchRefused) return err.status;
  const refused = refusedAs(err);
  if (refused !== undefined) return statusOfRefused(refused);
  console.error(err);
  return statusOfRefused(new InternalError({ message: err instanceof Error ? err.message : String(err) }));
};

/**
 * The server-sent stream of a watch: `work` writes its frames until it ends, and where it fails with its reader still there, one ERROR is
 * written after them.
 * @param c The watch's request.
 * @param work What writes the watch, given what sends a frame and the signal aborted once the reader is gone.
 */
export const watchStreamed = (c: RequestContext<ApiEnv>, work: (write: Write, gone: AbortSignal) => Promise<void>) =>
  streamSSE(c, async (stream) => {
    const gone = new AbortController();
    stream.onAbort(() => gone.abort());
    if (stream.aborted) gone.abort();
    const write: Write = (frame) => stream.writeSSE(frame);
    try {
      await work(write, gone.signal);
    } catch (err) {
      if (!gone.signal.aborted) await write(errorFrameOf(statusOfThrown(err)));
    }
  });
