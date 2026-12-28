/**
 * The answers a person is giving at a gate, one draft for each run, step and try, kept in the query client every surface shares: a question
 * drawn anywhere for that gate and the gate's one press read the same. Nothing is fetched, and nothing is kept past the page.
 */
import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query';
import { askedIn } from './asks.ts';
import { recommendedDraft, type Draft } from 'ui/facts/question-draft/questionDraft';
import type { StepView } from './runView.ts';

/**
 * The draft of the gate of `step`, its current try's: what the person wrote, or while they have touched nothing the recommended answers;
 * `touched`, whether they did; `write`, which keeps the next one; and `forget`, for once the api has taken the answers.
 * @param run The run's id.
 * @param step The gated step, whose closeout asks the questions.
 */
export function useGateDraft(run: string, step: StepView) {
  const client = useQueryClient();
  const queryKey = ['gate-draft', run, step.name, step.current?.try ?? 0];
  const kept = useQuery<Draft | null>({ queryKey, queryFn: skipToken, staleTime: Infinity, gcTime: Infinity }).data ?? null;
  return {
    draft: kept ?? recommendedDraft(askedIn(step.closeout), {}),
    touched: kept !== null,
    write: (next: Draft) => {
      client.setQueryData<Draft | null>(queryKey, next);
    },
    forget: () => {
      client.setQueryData<Draft | null>(queryKey, null);
    },
  };
}
