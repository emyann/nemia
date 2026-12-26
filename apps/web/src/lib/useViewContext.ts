/** The context the parts of a step's view are drawn from (`viewContextOf`), with who looks and what they have answered so far. */
import type { StepView } from './runView';
import { useGateDraft } from './useGateDraft';
import { useMayAnswer } from './useMayAnswer';
import { viewContextOf, type ViewContext, type ViewRun } from './viewContext';

/**
 * The context of the closeout `step` shows, for who looks at the board.
 * @param run The run's facts.
 * @param step The step, as the run's view has it.
 * @param readAll Opens the whole of a field; null where what is drawn is the whole already.
 */
export function useViewContext(run: ViewRun, step: StepView, readAll: ViewContext['does']['readAll']) {
  const holder = useMayAnswer(step);
  const { draft, write } = useGateDraft(run.id, step);
  return viewContextOf({ run, step, holder, draft, onDraft: write, readAll });
}
