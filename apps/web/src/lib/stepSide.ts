/**
 * What a picked step's side panel says of what it takes and of its tries (`takesOf`, `tryRowsOf`). The laws are proved by
 * `contracts/step-side.contract.ts`. Pure.
 */
import type { WithOwn, IntoTakes, TakesOf, Unmade, TryRowsOf } from '../../contracts/step-side.contract.ts';

/**
 * The takes the hand-offs into the step make: each as the graph draws it, in its order.
 * @param step The step.
 * @param arcs The hand-offs the graph draws for it.
 */
export const intoTakes: IntoTakes = (step, arcs) =>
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
export const withOwn: WithOwn = (handOffs, handed, source) => {
  const all = [...handOffs, ...handed.map((thing) => ({ thing, from: source, line: 'brief' as const }))];
  return all.length === 0 ? [{ thing: 'brief', from: source, line: 'brief' as const }] : all;
};

/**
 * The things the step takes: each hand-off into it, then each thing the run was handed that it consumes, from the run's source, and the
 * run's brief where it is handed nothing else.
 * @param step The step.
 * @param handed What it consumes that no step makes (`unmade`).
 * @param arcs The hand-offs the graph draws for it.
 * @param source Where the run's own things come from, in words.
 */
export const takesOf: TakesOf = (step, handed, arcs, source) => {
  return withOwn(intoTakes(step, arcs), handed, source);
};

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
