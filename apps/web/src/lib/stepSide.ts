/**
 * What a step takes and its tries, as its side panel and its page say them (`stepTakesOf`, `takesOf`, `tryRowsOf`). The laws are proved
 * by `contracts/step-side.contract.ts`. Pure.
 */
import type { WithOwn, IntoTakes, TakesOf, Unmade, TryRowsOf } from '../../contracts/step-side.contract.ts';
import { handoffsOf } from './handoffs.ts';
import { runHandoffsOf } from './runHandoffs.ts';
import type { RunDetail, StepView } from './runView.ts';

/**
 * The takes the hand-offs into the step make: each as the graph draws it, in its order.
 * @param step The step.
 * @param arcs The hand-offs the graph draws for it.
 */
const intoTakes: IntoTakes = (step, arcs) =>
  arcs.filter((arc) => arc.to === step).map((arc) => ({ thing: arc.thing, from: arc.from, line: arc.line }));

/**
 * What the step consumes that no step of the run makes.
 * @param consumes What it consumes.
 * @param made What the run's steps make.
 */
export const unmade: Unmade = (consumes, made) => consumes.filter((thing) => !made.includes(thing));

/**
 * The hand-offs' takes, then a take of each thing the run was handed, from its source, dotted; the run's brief alone where there are none.
 * @param handOffs The takes the hand-offs make.
 * @param handed The things the run was handed.
 * @param source Where the run's own things come from, in words.
 */
const withOwn: WithOwn = (handOffs, handed, source) => {
  const all = [...handOffs, ...handed.map((thing) => ({ thing, from: source, line: 'brief' as const }))];
  return all.length === 0 ? [{ thing: 'brief', from: source, line: 'brief' as const }] : all;
};

/**
 * The things the step takes: each hand-off into it, then each thing the run was handed that it consumes, from the run's source, and the
 * run's brief where it is handed nothing else.
 * @public tsverify proves it through this export.
 * @param step The step.
 * @param handed What it consumes that no step makes (`unmade`).
 * @param arcs The hand-offs the graph draws for it.
 * @param source Where the run's own things come from, in words.
 */
export const takesOf: TakesOf = (step, handed, arcs, source) => {
  return withOwn(intoTakes(step, arcs), handed, source);
};

/**
 * What the step `step` of `run` takes, read from the run's graph and the step's record: `takesOf` of its hand-offs, what the run was handed
 * named from the card the run was started from, or from the run.
 * @param run The run, for its graph and its steps.
 * @param step The step.
 */
export function stepTakesOf(run: RunDetail, step: StepView) {
  const { carried, marks } = runHandoffsOf(run);
  const made = run.steps.flatMap((s) => s.spec?.produces ?? []);
  return takesOf(
    step.name,
    unmade(step.spec?.consumes ?? [], made),
    handoffsOf(step.name, carried, marks),
    run.from ? 'the card' : 'the run',
  );
}

/**
 * When the try the step shows ran, and for how long: from its place on the run's clock, else from its latest attempt, and to `now` while
 * it is at work (`end` null). Null where no session of it has started.
 * @param step The step, as the run's view has it.
 * @param now The instant now.
 */
export function ranOf(step: StepView, now: Date) {
  const session = step.timeline.find((t) => t.try === step.shown)?.session ?? null;
  const latest = step.tries.find((t) => t.try === step.shown)?.attempts.latest ?? null;
  const start = session?.spawnedAt ?? latest?.startedAt ?? null;
  if (start === null) return null;
  const end = session?.endedAt ?? latest?.endedAt ?? null;
  const ms = session?.ranMs ?? (end === null ? now.getTime() : Date.parse(end)) - Date.parse(start);
  return { start, end, ms };
}

/**
 * The step's tries newest first, each person's answer under the try it answered, and a cost only on a try that ran its own session.
 * @param tries The step's tries, oldest first.
 */
export const tryRowsOf: TryRowsOf = (tries) =>
  tries
    .map((t) => {
      const next = tries.at(t.try);
      return {
        try: t.try,
        cost: t.sessionOf === null ? t.costUsd : null,
        answer: next === undefined || next.answer === null ? null : { text: next.answer, by: next.answeredBy },
      };
    })
    .reverse();
