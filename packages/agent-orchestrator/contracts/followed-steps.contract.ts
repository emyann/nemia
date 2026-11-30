/**
 * What a run already filed takes of its workflow folder as it stands now (agent-orchestrator, src/revisions/revisions.ts): the steps that
 * take the folder's copy (`takenOnFollow`), and the steps the run holds once they have (`followedSteps`). Read by `followPass` (a factory
 * that follows revisions, on a pass with a filing due) and by `nemia refresh` (src/revisions/pin.verb.ts).
 *
 * A run takes new content, never a new shape: the step set it froze, and what each step waits on, is handed, continues and loops on,
 * stay as the run froze them, whatever the folder's copy of a step names now — a step that names a node the run never filed would
 * wait on nothing the run holds, and the gate before it would set caps for no step after it. And a step takes the folder's copy at its
 * own filing alone: a step whose task the run holds — running, signed off, or approved at its gate — keeps the definition it was filed
 * on, so its closeout, its gate and the caps its approval set are judged by the definition they were given under.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { StepSpec } from '../src/step/step.ts';

/** Each name in `names` once. */
const onceEach = (names: readonly string[]) => names.every((n, i) => names.indexOf(n) === i);

/** The same names in the same order. */
const sameList = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

/** Two optional lists the same: both absent, or the same names in the same order. */
const sameOptional = (a: readonly string[] | undefined, b: readonly string[] | undefined) =>
  a === undefined ? b === undefined : b !== undefined && sameList(a, b);

/** The keys of a step that name other steps of its run: the run's shape, which a revision never moves. */
const sameEdges = (a: StepSpec, b: StepSpec) =>
  sameList(a.after, b.after) &&
  sameOptional(a.input, b.input) &&
  sameOptional(a.when, b.when) &&
  a.resume === b.resume &&
  a.loop === b.loop &&
  a.forEach === b.forEach;

/** The keys of a step that say what it is, rather than where it stands in its run: what a taken step reads off the folder's copy. */
const sameContent = (a: StepSpec, b: StepSpec) =>
  a.body === b.body &&
  a.agent === b.agent &&
  a.output === b.output &&
  a.gate === b.gate &&
  a.check === b.check &&
  a.checks === b.checks &&
  a.budget === b.budget &&
  a.model === b.model &&
  a.tools === b.tools;

const takenOnFollowSpec = spec<(names: readonly string[], filed: readonly string[], due: readonly string[]) => string[]>({
  requires: ({ input: [names] }) => onceEach(names),
  ensures: {
    onlyTheRunsSteps: {
      description: 'Only steps the run holds take anything, each once, in the order the run holds them: no step is added',
      condition: ({ input: [names], output }) =>
        onceEach(output) &&
        output.every((n, i) => names.includes(n) && (i === 0 || names.indexOf(output[i - 1] ?? '') < names.indexOf(n))),
    },
    aDueFilingTakes: {
      description: 'A step this pass files — a step started, a retry, a round — takes the folder as it stands: every filing is on the files as they are when it is due',
      condition: ({ input: [names, , due], output }) => names.every((n) => !due.includes(n) || output.includes(n)),
    },
    anUnfiledStepTakes: {
      description: 'A step whose place holds no task — never filed, or left unfiled by a round — takes the folder, for its filing to come',
      condition: ({ input: [names, filed], output }) => names.every((n) => filed.includes(n) || output.includes(n)),
    },
    aFiledStepKeepsItsDefinition: {
      description:
        'A step whose task the run holds and that is not filed again on this pass keeps the definition it was filed on: a change of the factory reopens no signed-off step and no approved gate',
      condition: ({ input: [, filed, due], output }) => output.every((n) => !filed.includes(n) || due.includes(n)),
    },
  },
});

/** `takenOnFollow`'s type, which the code takes: it then imports nothing of tsverify. */
export type TakenOnFollow = Implementation<typeof takenOnFollowSpec>;

const followedStepsSpec = spec<(frozen: readonly StepSpec[], folder: readonly StepSpec[], taken: readonly string[]) => StepSpec[]>({
  requires: ({ input: [frozen, folder] }) => onceEach(frozen.map((s) => s.name)) && onceEach(folder.map((s) => s.name)),
  ensures: {
    theStepSetStays: {
      description: 'The run holds the steps it froze, in its order: a revision adds no step and removes none',
      condition: ({ input: [frozen], output }) => output.length === frozen.length && output.every((s, i) => s.name === frozen[i]?.name),
    },
    theShapeStays: {
      description:
        'Every step waits on, is handed, continues and loops on what the run froze, whatever the folder names now: a node the run never filed is waited on by none',
      condition: ({ input: [frozen], output }) =>
        output.every((s, i) => {
          const was = frozen[i];
          return was !== undefined && sameEdges(s, was);
        }),
    },
    anUntakenStepIsKept: {
      description: 'A step that takes nothing is the one the run froze, whole',
      condition: ({ input: [frozen, , taken], output }) => output.every((s, i) => taken.includes(s.name) || s === frozen[i]),
    },
    aStepTheFolderLacksIsKept: {
      description: 'A step the folder no longer holds is kept as the run froze it',
      condition: ({ input: [frozen, folder], output }) => output.every((s, i) => folder.some((f) => f.name === s.name) || s === frozen[i]),
    },
    aTakenStepReadsTheFolder: {
      description: "A step that takes the folder says what the folder's copy says: its prose, agent, output, gate, checks, budget, model and tools",
      condition: ({ input: [frozen, folder, taken], output }) =>
        output.every((s, i) => {
          const f = folder.find((x) => x.name === frozen[i]?.name);
          return f === undefined || !taken.includes(s.name) || sameContent(s, f);
        }),
    },
  },
});

/** `followedSteps`'s type, which the code takes: it then imports nothing of tsverify. */
export type FollowedSteps = Implementation<typeof followedStepsSpec>;
