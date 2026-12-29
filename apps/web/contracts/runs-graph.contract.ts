/**
 * What the graph of the runs in flight draws (apps/web, src/lib/runsGraph.ts): the links into a run (`linksInto`), whether a link is drawn
 * (`linkDrawn`), what a link says by the run it leaves (`linkSays`), which count an open run is in (`countedAs`), and how many parts a run
 * has still to start (`partsToCome`). It reads the runs' served fields alone (`spec.after`, `status.holdUntil`, `spec.startedBy`,
 * `status.phase`, the graph's `count`), never the name of a workflow, a step or a field of a closeout.
 *
 * What stands behind each run (`behindOf`) follows links to any depth, which the verifier leaves bounded: its laws are
 * `behindTestedSpec`'s, which `test/runs-graph.test.ts` holds.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { NODE_KINDS, StepPhase } from 'objects';
import type { ChipTone } from './now-chip.contract.ts';

/** Why a run is linked to the one before it: it waits on it, a person holds it until that one lands, or that one started it. */
export type LinkKind = 'after' | 'held' | 'started';

/** A run by what links it: the runs it waits on, those a hold on it waits for, and the run that started it, null for none. */
export type LinkedRun = {
  readonly id: string;
  readonly after: readonly string[];
  readonly holdUntil: readonly string[];
  readonly startedBy: string | null;
};

/** A link into a run: the run it leaves, and why. */
export type LinkInto = { readonly from: string; readonly kind: LinkKind };

/** A link of the graph, from the run before to the one behind; `toCome` leads to a run's parts not started. */
export type GraphLink = { readonly from: string; readonly to: string; readonly kind: LinkKind | 'toCome' };

/** What stands behind each run, by its id, however far; a run with nothing behind it may have no entry. */
export type Behind = Readonly<Record<string, readonly string[]>>;

/** Whether the run names `from` in one of its three fields. */
const names = (run: LinkedRun, from: string) => run.after.includes(from) || run.holdUntil.includes(from) || run.startedBy === from;

const linksIntoSpec = spec<(run: LinkedRun, drawn: readonly string[]) => LinkInto[]>({
  requires: ({ input: [, drawn] }) => drawn.every((id, i) => drawn.every((other, j) => i === j || other !== id)),
  ensures: {
    onlyWhatTheRunNames: {
      description: 'A link comes only from a run this one waits on, is held until, or was started by, and never from itself',
      condition: ({ input: [run], output }) => output.every((link) => link.from !== run.id && names(run, link.from)),
    },
    onlyBetweenRunsDrawn: {
      description: 'A link never leaves a run the graph does not draw',
      condition: ({ input: [, drawn], output }) => output.every((link) => drawn.includes(link.from)),
    },
    everyRunItNames: {
      description: 'Every other run drawn that this one names has its link',
      condition: ({ input: [run, drawn], output }) =>
        drawn.every((id) => id === run.id || !names(run, id) || output.some((link) => link.from === id)),
    },
    oneLinkForTwoRuns: {
      description: 'Two runs are joined by one link, however many fields name the one before',
      condition: ({ output }) => output.every((link, i) => output.every((other, j) => i === j || other.from !== link.from)),
    },
    aHoldIsSaid: {
      description: 'A link says held exactly where a hold on the run waits for the one before, also where the run waits on it anyway',
      condition: ({ input: [run], output }) => output.every((link) => (link.kind === 'held') === run.holdUntil.includes(link.from)),
    },
    aStartIsNoWait: {
      description: 'A link says started only where the run neither waits on the one before nor is held until it lands',
      condition: ({ input: [run], output }) =>
        output.every(
          (link) => (link.kind === 'started') === (!run.after.includes(link.from) && !run.holdUntil.includes(link.from)),
        ),
    },
  },
});
/** `linksInto`'s type, which src/lib/runsGraph.ts takes. */
export type LinksInto = Implementation<typeof linksIntoSpec>;

/**
 * A longer way from the run a link leaves to the run it leads to, through a third run: whether every link of it is a wait (any kind but a
 * start, after which both runs go on at once), and whether it comes back, the third run and one of the two each standing behind the other.
 */
export type Way = { readonly waits: boolean; readonly comesBack: boolean };

/** Whether the way says what a link of `kind` says: a wait is said by waits alone, a start by any links, neither by a ring. */
const saysIt = (kind: LinkKind, way: Way) => !way.comesBack && (kind === 'started' || way.waits);

const linkDrawnSpec = spec<(kind: LinkKind, ways: readonly Way[]) => boolean>({
  ensures: {
    aHoldIsAlwaysDrawn: {
      description: 'A hold a person placed is drawn, also where a longer way says it',
      condition: ({ input: [kind], output }) => kind !== 'held' || output,
    },
    aLongerWaySaysIt: {
      description: 'Any other link is left out where a longer way says it: a wait by waits alone, a start by any links',
      condition: ({ input: [kind, ways], output }) => kind === 'held' || !output || ways.every((way) => !saysIt(kind, way)),
    },
    noneIsLost: {
      description: 'A link no longer way says is drawn, and links in a ring never hide each other',
      condition: ({ input: [kind, ways], output }) => output || ways.some((way) => saysIt(kind, way)),
    },
  },
});
/** `linkDrawn`'s type, which src/lib/runsGraph.ts takes. */
export type LinkDrawn = Implementation<typeof linkDrawnSpec>;

/** Whether `id` stands behind `run`. */
const isBehind = (behind: Behind, run: string, id: string) => behind[run]?.includes(id) === true;

/**
 * The laws of `behindOf`, which follows the links to any depth: no function takes an `Implementation` of them, and
 * `test/runs-graph.test.ts` holds each on the real function, over every graph of four runs and a ring.
 */
export const behindTestedSpec = spec<(links: readonly GraphLink[]) => Behind>({
  ensures: {
    allTheWay: {
      description: 'What a link leads to stands behind the run it leaves, and so does all that stands behind that',
      condition: ({ input: [links], output }) =>
        links.every(
          (link) =>
            link.from === link.to ||
            (isBehind(output, link.from, link.to) &&
              (output[link.to] ?? []).every((id) => id === link.from || isBehind(output, link.from, id))),
        ),
    },
    eachOnce: {
      description: 'Nothing is counted twice behind a run, and a run never stands behind itself',
      condition: ({ output }) =>
        Object.entries(output).every(([run, ids]) => ids.every((id, i) => id !== run && ids.every((other, j) => i === j || other !== id))),
    },
  },
});

/** What a link says, by the run it leaves: at work, it waits on you, it waits its turn, it failed, it is done, or it has not started. */
export type LinkSays = 'atWork' | 'yours' | 'waits' | 'failed' | 'done' | 'toCome';

/** The run a link leaves: whether it is over, whether it succeeded (`status.phase`), and the tone of what it does now. */
export type LinkSource = { readonly over: boolean; readonly succeeded: boolean; readonly tone: ChipTone };

const linkSaysSpec = spec<(kind: GraphLink['kind'], source: LinkSource) => LinkSays>({
  ensures: {
    partsNotStarted: {
      description: 'The link to parts not started says to come, whatever the run does, and no other link says it',
      condition: ({ input: [kind], output }) => (output === 'toCome') === (kind === 'toCome'),
    },
    doneIsASuccess: {
      description: 'A link says done exactly where the run before is over and succeeded',
      condition: ({ input: [kind, source], output }) => kind === 'toCome' || (output === 'done') === (source.over && source.succeeded),
    },
    failedIsSaid: {
      description: 'A link says failed exactly where the run before is over without success, or failed and waits on nobody',
      condition: ({ input: [kind, source], output }) =>
        kind === 'toCome' || (output === 'failed') === (source.over ? !source.succeeded : source.tone === 'failure'),
    },
    yoursIsOpen: {
      description: 'A link says it waits on you exactly where the run before is open and waits on you',
      condition: ({ input: [kind, source], output }) =>
        kind === 'toCome' || (output === 'yours') === (!source.over && source.tone === 'yours'),
    },
    atWorkIsOpen: {
      description: 'A link says at work exactly where the run before is open and at work',
      condition: ({ input: [kind, source], output }) =>
        kind === 'toCome' || (output === 'atWork') === (!source.over && source.tone === 'alive'),
    },
  },
});
/** `linkSays`'s type, which src/lib/runsGraph.ts takes. */
export type LinkSaysOf = Implementation<typeof linkSaysSpec>;

/** The counts of the open runs, each run in one. */
export type RunCount = 'yours' | 'alive' | 'waits' | 'failure';

const countedAsSpec = spec<(run: { readonly over: boolean; readonly tone: ChipTone }) => RunCount | null>({
  ensures: {
    onlyOpenRuns: {
      description: 'Every open run is in a count, and a run that is over is in none',
      condition: ({ input: [run], output }) => (output === null) === run.over,
    },
    asItsChipSays: {
      description: 'An open run is counted by what its chip says: on you, at work or failed',
      condition: ({ input: [run], output }) => run.over || run.tone === 'waits' || run.tone === 'rest' || output === run.tone,
    },
    atRestItWaits: {
      description: 'An open run with nothing at work, paused or queued, counts as waiting',
      condition: ({ input: [run], output }) => run.over || (run.tone !== 'waits' && run.tone !== 'rest') || output === 'waits',
    },
  },
});
/** `countedAs`'s type, which src/lib/runsGraph.ts takes. */
export type CountedAs = Implementation<typeof countedAsSpec>;

/**
 * A node of a run's graph as it starts parts: its kind, whether it acts once for each item of a list (`forEach`), where its step stands,
 * and the count on each edge into it, null where the edge serves none: it acts on one list, so the edges that serve a count serve the same.
 */
export type StartingNode = {
  readonly kind: (typeof NODE_KINDS)[number];
  readonly each: boolean;
  readonly phase: StepPhase;
  readonly counts: readonly (number | null)[];
};

/** Whether the node starts a run for each item of a list and has started none yet. */
const startsLater = (node: StartingNode) => node.kind === 'workflow' && node.each && node.phase === 'pending';

const partsToComeSpec = spec<(node: StartingNode) => number>({
  requires: ({ input: [node] }) =>
    node.counts.every((count) => count === null || (Number.isInteger(count) && count >= 0)) &&
    node.counts.every((count) => count === null || node.counts.every((other) => other === null || other === count)),
  ensures: {
    onlyBeforeItStarts: {
      description: 'Only a node that starts a run for each item of a list, and has not acted, has parts to come',
      condition: ({ input: [node], output }) => startsLater(node) || output === 0,
    },
    theCountServed: {
      description: 'The number is one an edge into the node serves, or none',
      condition: ({ input: [node], output }) => output === 0 || node.counts.some((count) => count === output),
    },
    noneIsMissed: {
      description: 'Where edges into the node serve the count, it is the number, once however many edges serve it',
      condition: ({ input: [node], output }) => !startsLater(node) || node.counts.every((count) => count === null || count === output),
    },
  },
});
/** `partsToCome`'s type, which src/lib/runsGraph.ts takes. */
export type PartsToCome = Implementation<typeof partsToComeSpec>;
