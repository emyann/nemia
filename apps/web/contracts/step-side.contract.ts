/**
 * What a picked step's side panel says of what it takes and of its tries, read from the run's graph and the step's record alone, never
 * from a step's or a workflow's name (`takesOf` and `tryRowsOf`, src/lib/stepSide.ts). It takes each hand-off into it as the run's graph
 * draws it (`handoffsOf`, contracts/hand-offs.contract.ts), then each thing it consumes that no step of the run makes, which the run was
 * handed when it started, and the run's brief where it is handed nothing else. Its tries are said newest first, each person's answer under
 * the try it answered, and a cost only on a try that ran a session of its own.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { HandoffArc, HandoffLine } from './hand-offs.contract.ts';

/** How a take is drawn: a hand-off's own line (solid, dashed or dotted ahead), or `brief`, dotted: handed to the run, by no step. */
export type TakeLine = HandoffLine | 'brief';

/** One thing the step takes: its name, where it comes from (a step's name, or the run's source in words), and how it is drawn. */
export type Take = { readonly thing: string; readonly from: string; readonly line: TakeLine };

/** The hand-offs into the step `step`: the arcs the graph draws whose taker it is, in the graph's order. */
const into = (step: string, arcs: readonly HandoffArc[]) => arcs.filter((arc) => arc.to === step);

/** The things the step consumes that no step of the run makes: the run was handed them when it started. */
const handedToTheRun = (consumes: readonly string[], made: readonly string[]) => consumes.filter((thing) => !made.includes(thing));

/** Whether a take is the thing `thing`, from `from`, drawn on `line`. */
const is = (take: Take | undefined, thing: string, from: string, line: TakeLine) =>
  take !== undefined && take.thing === thing && take.from === from && take.line === line;

const takesOfSpec = spec<
  (step: string, consumes: readonly string[], made: readonly string[], arcs: readonly HandoffArc[], source: string) => readonly Take[]
>({
  requires: ({ input: [, consumes] }) => consumes.every((thing, i) => consumes.findIndex((other) => other === thing) === i),
  ensures: {
    handOffsFirst: {
      description: 'Each hand-off into the step is a take, first, in the order the graph draws them, from its maker and on its line',
      condition: ({ input: [step, , , arcs], output }) =>
        into(step, arcs).every((arc, i) => is(output.at(i), arc.thing, arc.from, arc.line)),
    },
    thenWhatTheRunWasHanded: {
      description:
        "After them, each thing the step consumes that no step of the run makes is taken from the run's source, dotted, in the order it consumes them",
      condition: ({ input: [step, consumes, made, arcs, source], output }) => {
        const first = into(step, arcs).length;
        return handedToTheRun(consumes, made).every((thing, i) => is(output.at(first + i), thing, source, 'brief'));
      },
    },
    theBriefWhereNothingElse: {
      description:
        "A step handed nothing, by a step or by the run, takes the run's brief alone, from the run's source; a step handed something takes those things and nothing else",
      condition: ({ input: [step, consumes, made, arcs, source], output }) => {
        const handed = into(step, arcs).length + handedToTheRun(consumes, made).length;
        return handed === 0 ? output.length === 1 && is(output.at(0), 'brief', source, 'brief') : output.length === handed;
      },
    },
  },
});

/** `takesOf`'s type, which src/lib/stepSide.ts takes. */
export type TakesOf = Implementation<typeof takesOfSpec>;

/**
 * A try of the step as its list reads it: its number, what a person said to it when they asked for it and who said so as the record
 * words them (`actorWords`; null where the record names nobody), what its session cost in dollars (null where not measured), and the
 * number of the try whose session it ran, on a try that shared one (null on a try that ran its own).
 */
export type TryRecord = {
  readonly try: number;
  readonly answer: string | null;
  readonly answeredBy: string | null;
  readonly costUsd: number | null;
  readonly sessionOf: number | null;
};

/** A row of the step's tries: the try's number, its cost of its own (null where it has none to show), and the answer drawn under it. */
export type TryRow = {
  readonly try: number;
  readonly cost: number | null;
  readonly answer: { readonly text: string; readonly by: string | null } | null;
};

const tryRowsOfSpec = spec<(tries: readonly TryRecord[]) => readonly TryRow[]>({
  requires: ({ input: [tries] }) =>
    tries.every(
      (t, i) =>
        t.try === i + 1 &&
        (t.costUsd === null || (Number.isFinite(t.costUsd) && t.costUsd >= 0)) &&
        (t.sessionOf === null || (Number.isInteger(t.sessionOf) && t.sessionOf >= 1 && t.sessionOf < t.try)),
    ),
  ensures: {
    oneRowPerTry: {
      description: 'The list has one row for each try of the step',
      condition: ({ input: [tries], output }) => output.length === tries.length,
    },
    newestFirst: {
      description: 'The tries are listed newest first',
      condition: ({ input: [tries], output }) => output.every((row, i) => row.try === tries.length - i),
    },
    answerUnderTheTryItAnswered: {
      description:
        'A person’s answer, and who gave it, sits under the try it answered, the one before the try it was said to; a try nobody answered has none under it',
      condition: ({ input: [tries], output }) =>
        output.every((row) => {
          const next = tries.at(row.try);
          return next === undefined || next.answer === null
            ? row.answer === null
            : row.answer !== null && row.answer.text === next.answer && row.answer.by === next.answeredBy;
        }),
    },
    noCostOfASharedSession: {
      description:
        "A try that ran another try's session shows no cost of its own; a try that ran its own shows what its session cost, where it was measured",
      condition: ({ input: [tries], output }) =>
        output.every((row) => {
          const t = tries.at(row.try - 1);
          return t !== undefined && (t.sessionOf === null ? row.cost === t.costUsd : row.cost === null);
        }),
    },
  },
});

/** `tryRowsOf`'s type, which src/lib/stepSide.ts takes. */
export type TryRowsOf = Implementation<typeof tryRowsOfSpec>;
