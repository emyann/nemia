/** The context the parts of a step's view are drawn from (`viewContextOf`), with who looks and what they have answered so far. */
import type { StepView } from './runView';
import { useGateDraft } from './useGateDraft';
import { useMayAnswer } from './useMayAnswer';
import { viewContextOf, type ViewRun } from './viewContext';
import { type ViewContext } from 'ui/facts/viewContext';

/**
 * The context of the closeout `step` shows, for who looks at the board.
 * @param run The run's facts.
 * @param step The step, as the run's view has it.
 * @param taken Whether the api has taken an answer to its gate that the run, as it was last read, does not say yet.
 * @param readAll Opens the whole of a field; null where what is drawn is the whole already.
 */
export function useViewContext(run: ViewRun, step: StepView, taken: boolean, readAll: ViewContext['does']['readAll']) {
  const holder = useMayAnswer(step);
  const { draft, write } = useGateDraft(run.id, step);
  return viewContextOf({ run, step, holder, taken, draft, onDraft: write, readAll });
}
