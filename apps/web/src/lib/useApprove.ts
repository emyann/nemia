/**
 * The board's one approval of a step, wherever a person approves one: the run page's gate, the Factory's card and a loop out of rounds.
 */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { Decided, RunApprove } from 'objects';
import { approveStep, type QuestionAnswer } from './api/asks.ts';
import { useRunNamespace } from './runNamespace';
import { runsMoved } from './runWrites';

/** What an approval carries: its words, the answers to what the step asks, the budgets a person changed, the changes they declined
 * and, of those that widen access, accepted, their answer to each file the gate asks about, and whose decision it was. */
type ApprovalBody = {
  message?: string;
  answers?: readonly QuestionAnswer[];
  budgets?: readonly { step: string; usd: number }[];
  declined?: readonly { node: string; name: string }[];
  accepted?: readonly { node: string; name: string }[];
  files?: RunApprove['files'];
  decided?: Decided;
};

/**
 * An approval of a step through the api (`approveStep`) — at its gate, or of a loop out of rounds as it stands, which the package ends
 * as the CLI's `approve` does — then `onApproved`, then the run read again once (`runsMoved`): its detail, and the list the Factory's card
 * reads, each by its own key, never a decision, which is keyed by the state it was read for. Sent in the run's namespace: `namespace`
 * where the caller holds it, as a row of the list does, else the run's own (`useRunNamespace`).
 * @param runId The run's id.
 * @param step The name of the step approved.
 */
export function useApprove(runId: string, step: string, { onApproved, namespace }: { onApproved?: () => void; namespace?: string } = {}) {
  const queryClient = useQueryClient();
  const namespaceNow = useRunNamespace(runId, namespace);
  return useMutation({
    mutationFn: (how: ApprovalBody) => namespaceNow().then((ns) => approveStep(ns, runId, step, how)),
    onSuccess: async () => {
      await runsMoved(queryClient, runId);
      onApproved?.();
    },
  });
}
