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
 *
 * What a taken step reads off the folder (its prose, agent, output, gate, checks, budget, model and tools), and that a step not taken is
 * the
 * one the run froze, are not laws here: the verifier does not read a value built with a spread of a step, whose keys it does not know.
 * `test/revisions.test.ts` holds them.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { StepSpec } from '../src/step/step.ts';

/** Each name in `names` once. */
const onceEach = (names: readonly string[]) => names.every((n, i) => !names.slice(0, i).includes(n));

/** The same names in the same order. */
const sameList = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

/** Two optional lists the same: both absent, or the same names in the same order. */
const sameOptional = (a: readonly string[] | undefined, b: readonly string[] | undefined) =>
  a === undefined ? b === undefined : b !== undefined && sameList(a, b);

/** Two conditions' routes the same: both absent, or the same routes in the same order, each starting the same nodes in the same order. */
const sameRoutes = (
  a: Readonly<Record<string, readonly string[]>> | undefined,
  b: Readonly<Record<string, readonly string[]>> | undefined,
) =>
  a === undefined
    ? b === undefined
    : b !== undefined && sameList(Object.keys(a), Object.keys(b)) && Object.keys(a).every((r) => sameList(a[r] ?? [], b[r] ?? []));

/** The keys of a node that say what it is and name other nodes of its run: the run's shape, which a revision never moves. */
const sameEdges = (a: StepSpec, b: StepSpec) =>
  a.kind === b.kind &&
  sameList(a.after, b.after) &&
  sameOptional(a.input, b.input) &&
  sameRoutes(a.routes, b.routes) &&
  a.resume === b.resume &&
  a.loop === b.loop &&
  a.forEach === b.forEach;

const takenOnFollowSpec = spec<(names: readonly string[], filed: readonly string[], due: readonly string[]) => string[]>({
  requires: ({ input: [names] }) => onceEach(names),
  ensures: {
    onlyTheRunsSteps: {
      description: 'Only steps the run holds take anything, each once: no step is added',
      condition: ({ input: [names], output }) => onceEach(output) && output.every((n) => names.includes(n)),
    },
    aDueFilingTakes: {
      description:
        'A step this pass files — a step started, a retry, a round — takes the folder as it stands: every filing is on the files as they are when it is due',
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
        'Every node keeps its kind, and waits on, is handed, is started by the routes of, continues and loops on what the run froze, whatever the folder names now: a node the run never filed is waited on by none',
      condition: ({ input: [frozen], output }) =>
        output.every((s, i) => {
          const was = frozen[i];
          return was !== undefined && sameEdges(s, was);
        }),
    },
  },
});

/** `followedSteps`'s type, which the code takes: it then imports nothing of tsverify. */
export type FollowedSteps = Implementation<typeof followedStepsSpec>;
