/** The context of a step's view, built from the run and the step the board reads (`viewContextOf`), and that of a form's questions. */
import type { ViewContext } from 'ui/facts/viewContext';
import type { MayAnswer } from 'ui/facts/gateOwed';
import { gateOfStep } from './gate.ts';
import type { Draft } from 'ui/facts/question-draft/questionDraft';
import type { RunDetail, StepView } from './runView.ts';
import { stepFilesOf } from './stepPart.ts';
import { viewStandOf } from 'ui/facts/viewStand';

/** What the context reads of a run: its id, whether it was called off, which of its steps wait on a person, and its graph. */
export type ViewRun = Pick<RunDetail, 'id' | 'cancelledAt' | 'waitingOnYou' | 'graph'>;

/**
 * The context of the closeout a step shows: open while its gate waits on a person, or while it signed off blocked and asks with no gate,
 * which nobody answers in a view.
 * @param of The run's facts; the step as the run's view has it, the try it shows and the one that stands; whether the viewer may answer
 *   its gate, whether an answer of theirs is taken already, their answers in progress and what writes them; and what opens the whole of a
 *   field, null where there is no other whole.
 */
export function viewContextOf(of: {
  run: ViewRun;
  step: StepView;
  holder: MayAnswer;
  taken: boolean;
  draft: Draft;
  onDraft: (next: Draft) => void;
  readAll: ViewContext['does']['readAll'];
}) {
  const { run, step } = of;
  const gated = gateOfStep(run, step) !== null;
  const { state, answer, tick } = viewStandOf({
    given: step.closeout !== null,
    shown: step.shown,
    stands: step.current?.try ?? null,
    waits: gated || (step.reason === 'AwaitingAnswer' && run.cancelledAt === null),
    holder: gated ? of.holder : 'no',
    taken: of.taken,
    approved: step.gate?.approval != null,
  });
  const gate = state === 'superseded' ? null : step.gate;
  return {
    state,
    may: { answer, tick },
    data: {
      run: run.id,
      step: step.name,
      output: step.closeout?.output ?? {},
      questions: (field) => step.closeout?.questions.find((q) => q.field === field)?.questions ?? null,
      draft: of.draft,
      given: gate?.approval ?? null,
      budgets: gate?.budgets ?? null,
      changes: gate?.changes ?? null,
      asks: state === 'superseded' ? null : (step.stepAsks ?? null),
      files: stepFilesOf(step).named,
    },
    does: { answer: answer ? of.onDraft : null, readAll: of.readAll },
  } satisfies ViewContext as ViewContext;
}

/**
 * The context of questions a form asks and sends by a button of its own, outside any gate: open, the viewer's to answer, over the form's
 * own draft.
 * @param run The run's id.
 * @param step The step that asks.
 * @param draft The answers so far.
 * @param onDraft Writes them.
 */
export const formContextOf = (run: string, step: string, draft: Draft, onDraft: (next: Draft) => void) =>
  ({
    state: 'open',
    may: { answer: true, tick: false },
    data: {
      run,
      step,
      output: {},
      questions: () => null,
      draft,
      given: null,
      budgets: null,
      changes: null,
      asks: null,
      files: [],
    },
    does: { answer: onDraft, readAll: null },
  }) satisfies ViewContext;
