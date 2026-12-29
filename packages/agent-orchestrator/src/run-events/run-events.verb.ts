/**
 * The telling of a run's lifecycle events by the pass (`advance.verb.ts`), on every pass, before it files anything: what the run shows is
 * worked out off what the pass read (`runShown`), and the Run door writes the lines due with what is remembered of them, in one
 * transaction (`events.tell`). Told before a filing moves a step on, no occurrence is gone from the state before it is told.
 */
import { Clock, Effect } from 'effect';
import { committedLines } from '../feed/feed.verb.ts';
import type { FeedWords } from '../feed/index.ts';
import { withinEffect } from '../meter/tally.store.ts';
import { RunId } from '../record/record.model.ts';
import type { Run } from '../record/record.ts';
import { RunDoor } from '../runs/runs.store.ts';
import type { Assessment } from '../tick/assess.ts';
import type { RunRead } from '../tick/told.verb.ts';
import { runShown, runTelling } from './run-events.ts';

/**
 * Tells what the run shows that was not told: its lines written, logged and published. A pass that finds nothing new writes nothing.
 * @param run The run's record, as the pass holds it before it files.
 * @param read What the pass read of the run.
 * @param assessed What the pass judged of it.
 * @param feed The pass's words of it.
 */
export const tellRun = Effect.fn('tellRun')(function* (run: Run, read: RunRead, assessed: Assessment, feed: FeedWords) {
  const shown = runShown(run, read, assessed, feed);
  const at = new Date(yield* Clock.currentTimeMillis).toISOString();
  const { events } = yield* RunDoor;
  const written = yield* withinEffect(
    'act',
    events.tell(RunId.read(run.id), (told) => runTelling(run.id, shown, told, feed, at)),
  );
  if (written !== null) yield* committedLines(written);
});
