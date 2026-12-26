/**
 * A person's ask of a step's next try, as the board's rows make it: the CLI `retry`'s ways, the button and box every ask is made with, the
 * ask itself through the api (`useAsk`), and the api's refusal of it, verbatim (`Refusal`).
 */
import { createContext, useContext } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { askTry, type QuestionAnswer, type RetryMode } from '../../lib/api/asks.ts';
import { runsMoved } from '@/lib/runWrites';
import { useRunNamespace } from '@/lib/runNamespace';
import { Body } from '@/components/ui/ds';

/**
 * What a surface that holds a step's gate or answer in a view of its own (the waiting card's modal) gives it to call once the api has taken
 * a person's answer — an approval, a send-back, an ask of a try — so that the view closes on it; none where they stand on a page.
 */
export const Answered = createContext<(() => void) | null>(null);

/** The CLI `retry`'s ways that file a session, which an answer goes to. */
export type AnswerMode = Exclude<RetryMode, 'recheck'>;

/** Each way an answer goes, in its radios' order: the session continued first. */
export const ANSWER_MODES: readonly AnswerMode[] = ['continue', 'fresh'];

/** Each of them, as an answer offers it. */
export const MODES: Record<AnswerMode, string> = {
  continue: 'continue its session',
  fresh: 'a new session',
};

/**
 * An ask for a step's next try through the api (`askTry`), and the run read again once the api has it: its own record alone (`exact`),
 * never its decisions, which are keyed by the state of the run they were read for (`decisionStamp`) — a refetch of the key the page is on
 * would fill it with the answer for the state after this write, which is what the next key is for — and the list the Factory's card reads,
 * which answers a gate from the board.
 *
 * The request the api takes names the step at the gate, which a send-back asks again (`sendBackTo` in
 * agent-orchestrator). Its `answers` are a person's to the questions the step's closeout asks, which the api checks and writes as
 * the try's message, the `message` beside them their note.
 *
 * Its press stays out until the run is read again (`runsMoved`), which then says the ask is sent (`pendingAsk`): nothing can be pressed
 * twice between the two.
 *
 * Sent in the run's namespace: `namespace` where the caller holds it, as a card does, else the run's own (`useRunNamespace`).
 *
 * @param runId the run the try is asked of
 * @param step the step the try is asked for, unless a mutation names another
 * @param onAsked called once the api has taken the ask
 * @param namespace the run's namespace where the caller holds it, else the run's own is read
 */
export function useAsk(runId: string, step: string, onAsked: () => void, namespace?: string) {
  const queryClient = useQueryClient();
  const namespaceNow = useRunNamespace(runId, namespace);
  const answered = useContext(Answered);
  return useMutation({
    mutationFn: ({
      step: to,
      ...how
    }: {
      mode: RetryMode;
      message?: string;
      budget?: number;
      answers?: readonly QuestionAnswer[];
      step?: string;
    }) => namespaceNow().then((ns) => askTry(ns, runId, to ?? step, how)),
    onSuccess: async () => {
      await runsMoved(queryClient, runId);
      onAsked();
      answered?.();
    },
  });
}

/**
 * The api's refusal of an ask, beside what made it, verbatim: the package's sentence, or the api's own about the request. `not` says what
 * did not happen: `Not asked`, or `Not approved`.
 */
export function Refusal({ error, not = 'Not asked' }: { error: Error; not?: string }) {
  return (
    <div data-refused className="space-y-1 border border-failure bg-failure-container px-3 py-2">
      <Body size="medium" className="font-medium text-on-failure-container">
        {not}. The api refused it:
      </Body>
      <Body size="small" className="font-mono whitespace-pre-wrap break-words text-on-failure-container">
        {error.message}
      </Body>
    </div>
  );
}
