/** The context the parts of a step's view are drawn from (`viewContextOf`), with who looks and what they have answered so far. */
import { useContext } from 'react';
import type { ViewDoes } from 'ui/facts/viewContext';
import { VIEW_LENDS } from '@/components/closeout/viewLends';
import { HeldAnswers } from './heldAnswers';
import type { StepView } from './runView';
import { useGateDraft } from './useGateDraft';
import { useMayAnswer } from './useMayAnswer';
import { useViewer } from './useViewer';
import { viewContextOf, type ViewRun } from './viewContext';

/**
 * The context of the closeout `step` shows, for who looks at the board: with the answers of its own gate where that gate is held around
 * this, so what a person answers in the closeout and at the gate is one, and the gate's one press sends it.
 * @param run The run's facts.
 * @param step The step, as the run's view has it.
 * @param readAll Opens the whole of a field; null where what is drawn is the whole already.
 */
export function useViewContext(run: ViewRun, step: StepView, readAll: ViewDoes['readAll']) {
  const holder = useMayAnswer(step);
  const gate = useContext(HeldAnswers);
  const { draft, write } = useGateDraft(run.id, step);
  const ofStep = useViewer({ run: run.id, of: 'step', step: step.name });
  const ofGate = useViewer({ run: run.id, of: 'gate', step: step.name });
  return viewContextOf({
    run,
    step,
    holder,
    gate,
    draft,
    onDraft: write,
    readAll,
    opens: (of, path) => (of === 'gate' ? ofGate : ofStep)(path),
    lends: VIEW_LENDS,
  });
}
