/**
 * What a picked step's side panel says of what it takes and of its tries (`takesOf`, `tryRowsOf`). The laws are proved by
 * `contracts/step-side.contract.ts`. Pure.
 */
import type { TakesOf, TryRowsOf } from '../../contracts/step-side.contract.ts';

/**
 * The things the step takes: each hand-off into it, then each thing it consumes that no step makes, from the run's source, and the
 * run's brief where it is handed nothing else.
 * @param step The step.
 * @param consumes What it consumes.
 * @param made What the run's steps make.
 * @param arcs The hand-offs the graph draws for it.
 * @param source Where the run's own things come from, in words.
 */
export const takesOf: TakesOf = (step, consumes, made, arcs, source) => {
  const handed = arcs.filter((arc) => arc.to === step).map((arc) => ({ thing: arc.thing, from: arc.from, line: arc.line }));
  const own = consumes.filter((thing) => !made.includes(thing)).map((thing) => ({ thing, from: source, line: 'brief' as const }));
  const all = [...handed, ...own];
  return all.length === 0 ? [{ thing: 'brief', from: source, line: 'brief' as const }] : all;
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
