/**
 * Her action ask in the chat (the chat event kind `proposal`), the canvas's boards 5 and 6: a one-question ask whose choices carry no
 * explanation of their own, so each choice is said whole by its own button — the first filled, as her chat's own Answer is, and the rest
 * outlined, as the canvas draws them — and nothing else is asked of the person. Filled and not tonal: a tonal ground is the panel's own
 * ground here, so the choice she puts first would read as the plainest thing on the row, and the lesser choice as the button. Answered, it
 * keeps her words and her tag turns to `Proposed`, with the line that says what they chose (board 6).
 *
 * `drawnAsk` says when an ask is drawn this way; one whose choices explain themselves is `ChatAsk`, and several questions `ChatAskMany`.
 */
import { Button } from '@/components/ui/ds';
import { Refusal } from '@/components/gate/Ask';
import { Pending } from '@/components/look';
import type { AskPick } from '@/lib/api/chat';
import { askState, type ChatAsk as Ask } from '@/lib/chatFollowing';
import type { ChatAnswering } from '@/lib/useNemiaChat';
import { AskChose, AskHead, AskWords } from './ChatAsk';

/** Board 5 and board 6: her words, one button for each choice, and the choice on its line once it is made. */
export function ChatActions({
  ask,
  answering,
  onAnswer,
}: {
  ask: Ask;
  answering?: ChatAnswering;
  onAnswer: (id: string, picks: readonly AskPick[]) => void;
}) {
  const question = ask.questions[0];
  const open = askState(ask) === 'open';
  const out = answering?.write.kind === 'out';
  return (
    <div data-chat-ask="actions" className="flex max-w-[94%] flex-col gap-2.5">
      <AskHead ask={ask} />
      <AskWords text={ask.text} />
      {question !== undefined && open && (
        <>
          <div className="flex flex-wrap gap-2">
            {question.options.map((option) => (
              <Button
                key={option.label}
                data-chat-action={option.label}
                size="xsmall"
                variant="outlined"
                icon={out && answering?.picks.some((pick) => pick.labels?.includes(option.label)) ? Pending : undefined}
                isDisabled={out}
                onPress={() => onAnswer(ask.call, [{ question: question.question, labels: [option.label] }])}
              >
                {option.label}
              </Button>
            ))}
          </div>
          {answering?.write.kind === 'refused' && <Refusal error={answering.write.error} not="Not answered" />}
        </>
      )}
      <AskChose ask={ask} />
    </div>
  );
}
