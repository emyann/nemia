/**
 * Why `nemia say` will not hand a step's session words, before the engine is asked (agent-orchestrator, src/say/say.ts, `sayRefusal`):
 * the refusal's kind and its cause code, which `sayRun` (say.verb.ts) carries as `details.causes[0].reason` under the step's `Run`, so a
 * caller switches on the code, never on the words. Null where the engine may be asked, or where the words are kept for a step nothing of
 * which is filed yet.
 *
 * The laws are the domain's: a step the run lacks is not there; a cancelled run is steered no more; a pruned run files nothing more; a
 * step between tries has no session; a step filed whose session has not begun has none yet; a settled session hears nothing; a step
 * nothing of which is filed keeps the words; a session begun is the engine's to judge. The words of each refusal are nobody's law.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { Run, TaskPhase } from '../src/record/record.ts';
import type { StepSpec } from '../src/step/step.ts';

/**
 * What made a say refused, as the cause code its `Status` carries: the step is not the run's (`FieldValueNotFound`), the run was
 * cancelled (`RunCancelled`) or pruned (`RunPruned`), the step has no session: none filed while a try is behind it, or one filed that has
 * not begun (`NoSession`), or its current try's session has settled (`SessionEnded`). Each is a word of `objects`' `CAUSE_CODES`.
 */
export type SayCause = 'FieldValueNotFound' | 'RunCancelled' | 'RunPruned' | 'NoSession' | 'SessionEnded';

/** A say refused before the engine is asked: its kind, its cause and words that say what to do instead. */
export type SayRefused = { kind: 'NotFound' | 'Conflict'; cause: SayCause; message: string };

/** Whether the run has the step `name`: its workflow names it, and its record holds it. */
const hasStep = (steps: readonly StepSpec[], run: Run, name: string) =>
  steps.some((s) => s.name === name) && Object.hasOwn(run.steps, name) && run.steps[name] !== undefined;

/** Whether a task's phase is one it has settled in. */
const settled = (phase: TaskPhase) => phase === 'succeeded' || phase === 'failed' || phase === 'stopped';

/** The task the step's current try is filed as, or null where none is. */
const taskOf = (run: Run, name: string) => run.steps[name]?.taskId ?? null;

/** Whether tries of the step are behind it. */
const triesBehind = (run: Run, name: string) => (run.steps[name]?.tries?.length ?? 0) > 0;

const sayRefusalSpec = spec<(steps: readonly StepSpec[], run: Run, name: string, phase: TaskPhase) => SayRefused | null>({
  ensures: {
    aStepItLacksIsNotFound: {
      description: 'Words for a step the run does not have are refused NotFound, the step a field not found',
      condition: ({ input: [steps, run, name], output }) =>
        hasStep(steps, run, name) || (output?.kind === 'NotFound' && output.cause === 'FieldValueNotFound'),
    },
    onlyAStepItLacksIsNotFound: {
      description: 'Every other refusal of a say is a Conflict: the step is there, and the state of the run forbids it',
      condition: ({ input: [steps, run, name], output }) =>
        !hasStep(steps, run, name) || output === null || (output.kind === 'Conflict' && output.cause !== 'FieldValueNotFound'),
    },
    aCancelledRunIsSteeredNoMore: {
      description: 'Words for a step of a cancelled run are refused RunCancelled',
      condition: ({ input: [steps, run, name], output }) =>
        !hasStep(steps, run, name) || !run.cancelledAt || output?.cause === 'RunCancelled',
    },
    aPrunedRunFilesNothingMore: {
      description: 'Words for a step of a pruned run that is not filed, or whose session settled, are refused RunPruned',
      condition: ({ input: [steps, run, name, phase], output }) => {
        if (!hasStep(steps, run, name) || run.cancelledAt || !run.pruned) return true;
        const task = taskOf(run, name);
        return (task !== null && task !== '' && !settled(phase)) || output?.cause === 'RunPruned';
      },
    },
    noSessionBetweenTries: {
      description: 'Words for a step with tries behind it and none filed now are refused NoSession',
      condition: ({ input: [steps, run, name], output }) => {
        if (!hasStep(steps, run, name) || run.cancelledAt || run.pruned) return true;
        const task = taskOf(run, name);
        return (task !== null && task !== '') || !triesBehind(run, name) || output?.cause === 'NoSession';
      },
    },
    aSettledSessionHearsNothing: {
      description: "Words for a step whose current try's task has settled are refused SessionEnded",
      condition: ({ input: [steps, run, name, phase], output }) => {
        if (!hasStep(steps, run, name) || run.cancelledAt || run.pruned) return true;
        const task = taskOf(run, name);
        return task === null || task === '' || !settled(phase) || output?.cause === 'SessionEnded';
      },
    },
    aStepNotFiledKeepsTheWords: {
      description: 'Words for a step nothing of which is filed, of a run neither cancelled nor pruned, are not refused: they are kept',
      condition: ({ input: [steps, run, name], output }) => {
        if (!hasStep(steps, run, name) || run.cancelledAt || run.pruned) return true;
        const task = taskOf(run, name);
        return (task !== null && task !== '') || triesBehind(run, name) || output === null;
      },
    },
    aSessionNotBegunIsNoSession: {
      description: 'Words for a step filed whose session has not begun, of a run not cancelled, are refused NoSession',
      condition: ({ input: [steps, run, name, phase], output }) => {
        if (!hasStep(steps, run, name) || run.cancelledAt) return true;
        const task = taskOf(run, name);
        return task === null || task === '' || phase !== 'pending' || output?.cause === 'NoSession';
      },
    },
    aSessionBegunIsTheEngines: {
      description: 'Words for a step whose current session has begun and not settled, of a run not cancelled, are the engine’s to judge',
      condition: ({ input: [steps, run, name, phase], output }) => {
        if (!hasStep(steps, run, name) || run.cancelledAt) return true;
        const task = taskOf(run, name);
        return task === null || task === '' || phase === 'pending' || settled(phase) || output === null;
      },
    },
  },
});

/** `sayRefusal`'s type, which `src/say/say.ts` takes: it then imports nothing of tsverify. */
export type SayRefusal = Implementation<typeof sayRefusalSpec>;
