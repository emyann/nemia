/**
 * What a step takes, as its page and the panel beside a run say it, read from the run's graph and the step's record alone, never from a
 * step's or a workflow's name (`takesOf`, src/lib/stepSide.ts). It takes each hand-off into it as the run's graph draws it (`handoffsOf`,
 * contracts/hand-offs.contract.ts), then each thing it consumes that no step of the run makes, which the run was handed when it started,
 * and the run's brief where it is handed nothing else.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { HandoffArc, HandoffLine } from './hand-offs.contract.ts';

/** How a take is drawn: a hand-off's own line (solid, dashed or dotted ahead), or `brief`, dotted: handed to the run, by no step. */
export type TakeLine = HandoffLine | 'brief';

/** One thing the step takes: its name, where it comes from (a step's name, or the run's source in words), and how it is drawn. */
export type Take = { readonly thing: string; readonly from: string; readonly line: TakeLine };

/** The hand-offs into the step `step`: the arcs the graph draws whose taker it is, in the graph's order. */
const into = (step: string, arcs: readonly HandoffArc[]) => arcs.filter((arc) => arc.to === step);

/** Whether a take is the thing `thing`, from `from`, drawn on `line`. */
const is = (take: Take | undefined, thing: string, from: string, line: TakeLine) =>
  take !== undefined && take.thing === thing && take.from === from && take.line === line;

const intoTakesSpec = spec<(step: string, arcs: readonly HandoffArc[]) => readonly Take[]>({
  ensures: {
    oneForEachHandOff: {
      description: 'There is one take for each hand-off into the step',
      condition: ({ input: [step, arcs], output }) => output.length === into(step, arcs).length,
    },
    eachFromItsMaker: {
      description: "Each take is a hand-off's thing, from its maker, on its line, in the order the graph draws them",
      condition: ({ input: [step, arcs], output }) => into(step, arcs).every((arc, i) => is(output.at(i), arc.thing, arc.from, arc.line)),
    },
  },
});

/** `intoTakes`'s type, which src/lib/stepSide.ts takes. */
export type IntoTakes = Implementation<typeof intoTakesSpec>;

const unmadeSpec = spec<(consumes: readonly string[], made: readonly string[]) => readonly string[]>({
  ensures: {
    noneOfThemMade: {
      description: 'No thing it keeps is made by a step of the run',
      condition: ({ input: [, made], output }) => output.every((thing) => !made.includes(thing)),
    },
    onlyWhatItConsumes: {
      description: 'Everything it keeps is a thing the step consumes',
      condition: ({ input: [consumes], output }) => output.every((thing) => consumes.includes(thing)),
    },
    everyOtherKept: {
      description: 'Every thing the step consumes that no step makes is kept',
      condition: ({ input: [consumes, made], output }) => consumes.every((thing) => made.includes(thing) || output.includes(thing)),
    },
  },
});

/** `unmade`'s type, which src/lib/stepSide.ts takes. */
export type Unmade = Implementation<typeof unmadeSpec>;

const withOwnSpec = spec<(handOffs: readonly Take[], handed: readonly string[], source: string) => readonly Take[]>({
  ensures: {
    handOffsFirst: {
      description: 'The hand-offs come first, as they were given',
      condition: ({ input: [handOffs], output }) => handOffs.every((take, i) => is(output.at(i), take.thing, take.from, take.line)),
    },
    thenFromTheSource: {
      description: "After them, each thing the run was handed, from the run's source, dotted, in the order given",
      condition: ({ input: [handOffs, handed, source], output }) =>
        handed.every((thing, i) => is(output.at(handOffs.length + i), thing, source, 'brief')),
    },
    nothingElse: {
      description: "Nothing else is taken, but the run's brief alone where there was nothing to take",
      condition: ({ input: [handOffs, handed, source], output }) =>
        handOffs.length + handed.length === 0
          ? output.length === 1 && is(output.at(0), 'brief', source, 'brief')
          : output.length === handOffs.length + handed.length,
    },
  },
});

/** `withOwn`'s type, which src/lib/stepSide.ts takes. */
export type WithOwn = Implementation<typeof withOwnSpec>;

const takesOfSpec = spec<(step: string, handed: readonly string[], arcs: readonly HandoffArc[], source: string) => readonly Take[]>({
  ensures: {
    handOffsFirst: {
      description: 'Each hand-off into the step is a take, first, in the order the graph draws them, from its maker and on its line',
      condition: ({ input: [step, , arcs], output }) => into(step, arcs).every((arc, i) => is(output.at(i), arc.thing, arc.from, arc.line)),
    },
    thenWhatTheRunWasHanded: {
      description:
        "After them, each thing the step consumes that no step of the run makes is taken from the run's source, dotted, in the order it consumes them",
      condition: ({ input: [step, handed, arcs, source], output }) =>
        handed.every((thing, i) => is(output.at(into(step, arcs).length + i), thing, source, 'brief')),
    },
    theBriefWhereNothingElse: {
      description:
        "A step handed nothing, by a step or by the run, takes the run's brief alone, from the run's source; a step handed something takes those things and nothing else",
      condition: ({ input: [step, handed, arcs, source], output }) => {
        const taken = into(step, arcs).length + handed.length;
        return taken === 0 ? output.length === 1 && is(output.at(0), 'brief', source, 'brief') : output.length === taken;
      },
    },
  },
});

/** `takesOf`'s type, which src/lib/stepSide.ts takes. */
export type TakesOf = Implementation<typeof takesOfSpec>;
