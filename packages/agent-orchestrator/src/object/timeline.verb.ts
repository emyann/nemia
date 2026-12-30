/**
 * A run's timeline, as its record read serves it (`RunTimeline`, run.model.ts): each round of its loops with what it cost, the run in
 * total with what it cost, its slot, and each step's tries on the clock with what each used itself and the skills they loaded. Off the
 * one read of the run (`runReading`) its object is built from, and worked out when asked: the object's status holds none of it.
 */
import { Effect } from 'effect';
import { addSpend, type Run, type SpendOf } from '../run.ts';
import { loopSpan, type StepSpec } from '../workflow.ts';
import { spentOf } from '../summary/judged.verb.ts';
import { ranItself, type Timeline, type TimelineTotal, type TimelineTry } from '../timeline/index.ts';
import { usedOf } from '../resource/index.ts';
import { loadedSkillsOf } from '../skills/loaded.verb.ts';
import { runReading } from './read.verb.ts';
import type { RunTimeline } from './run.model.ts';

/** A run's timeline, or why it is not judged, in the words the list says it with. */
type RunTimelineAnswer = RunTimeline | { unjudged: string };

/**
 * What a round of a loop cost: the session of each try the package's `timeline` counts in that round — the steps the loop files again
 * (`loopSpan`), a session each once, which a try a recheck reached has none of — added up (`addSpend`).
 * @param clock The run's timeline.
 * @param steps The steps the run is judged by.
 * @param total The round's total.
 * @param spendOf What a task cost.
 */
function roundSpend(clock: Timeline, steps: readonly StepSpec[], total: TimelineTotal, spendOf: SpendOf) {
  const looping = steps.find((s) => s.name === total.loop);
  const names = looping ? loopSpan(steps, looping) : [];
  return addSpend(
    names.flatMap((name) =>
      (clock.steps[name] ?? []).flatMap((t) => (t.round === total.round && t.session ? [spendOf(t.session.taskId)] : [])),
    ),
  );
}

/**
 * What each of a step's tries loaded, each skill with where it was held, null for a try whose session did not say; with no step to find
 * the folders by, no skill's origin is known.
 * @param home The store's root.
 * @param run The run.
 * @param step The step as the run judges it, or undefined where the workflow it froze has none by the name.
 * @param tried The step's tries on the clock.
 */
const triesLoaded = (home: string, run: Run, step: StepSpec | undefined, tried: ReadonlyArray<Pick<TimelineTry, 'skills'>>) =>
  step
    ? loadedSkillsOf(
        home,
        run,
        step,
        tried.map((t) => t.skills),
      )
    : tried.map((t) => t.skills?.map((row) => ({ ...row, origin: null })) ?? null);

/**
 * The run's timeline (`RunTimeline`), or why it is not judged, in the words the list says it with (`{ unjudged }`). A program over the
 * engine, the place and the store's root.
 * @param run The run.
 */
export const runTimelineOf = Effect.fn('runTimelineOf')(function* (run: Run) {
  const at = yield* runReading(run);
  if ('unjudged' in at) {
    const unjudged: RunTimelineAnswer = { unjudged: at.unjudged };
    return unjudged;
  }
  const { clock, steps, judged, names, home } = at;
  const stepsOf = names.map((name) => {
    const tried = clock.steps[name] ?? [];
    const loaded = triesLoaded(
      home,
      run,
      steps.find((s) => s.name === name),
      tried,
    );
    const context = steps.find((s) => s.name === name)?.context;
    return { name, tries: tried.map((t, i) => ({ ...t, used: ranItself(t) ? usedOf(t.used, context) : null, skills: loaded[i] ?? null })) };
  });
  const timeline: RunTimelineAnswer = {
    rounds: clock.rounds.map((r) => ({ ...r, cost: spentOf(roundSpend(clock, steps, r, judged.spendOf)) })),
    run: { ...clock.run, cost: judged.cost },
    slot: clock.slot,
    steps: stepsOf,
  };
  return timeline;
});
