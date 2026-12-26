/**
 * The answer to a step that signed off blocked past its budget (`RaiseRow`), beside a box for the cap its try raises, and what that try
 * sends (`raiseBody`).
 */
import { useId, useState } from 'react';
import type { Question } from '../../lib/api/tries.ts';
import { askedSaid, raiseTo, type Answer } from '../../lib/asks';
import { OFFERS } from '../../lib/words';
import { type AnswerMode, Refusal, useAsk } from './Ask';
import { AskedRow, Asks, ModeChoice, RecommendButton } from './QuestionsForm';
import { answersFrom, unanswered, type Draft } from '../../lib/question-draft/questionDraft.ts';
import { formContextOf } from '../../lib/viewContext';
import type { Frozen } from '../../lib/frozen';
import { Body, TextField } from '@/components/ui/ds';
import { Questions } from '@/components/catalog';
import { PendingButton } from '@/components/look';
import { AmountField } from '../field/AmountField';

/** An answer whose try raises its step's cap. */
type Raise = Extract<Answer, { case: 'raise' }>;

/**
 * A step that signed off blocked past its budget: its word, with the amounts; what it asks; a box for the answer, which the button waits
 * for; and a box for the cap to raise it to, started at the first whole dollar above what the package says it has to pass (`raiseTo`).
 * One ask carries both, the CLI's `retry --budget <amount> --message "<answer>"`: once a try is asked, a second ask carrying the answer
 * is refused as already asked. Where its closeout asks questions as data (`questions`), the fields that answer them by choosing instead,
 * with the recommended answers and a note beside them, the button waiting until each has a choice or words.
 *
 * The amount and the answer go as typed: an amount the package refuses is refused in its words, beside the box, the amount still in it,
 * and an empty box sends none, which it refuses too. Once the api has the ask, what the tick does with it, until the run is read again
 * and the step's note says it.
 */
export function RaiseRow({ runId, offer }: { runId: string; offer: Raise }) {
  const [amount, setAmount] = useState(() => String(raiseTo(offer.above)));
  const [message, setMessage] = useState('');
  const [draft, setDraft] = useState<Draft>({});
  const [mode, setMode] = useState<AnswerMode>('continue');
  const field = useId();
  const ask = useAsk(runId, offer.step, () => setMessage(''));
  const { questions } = offer;
  const choosing = questions.length > 0;
  const left = unanswered(questions, draft);
  const hint = choosing ? OFFERS.answer.note : OFFERS.answer.placeholder;

  if (ask.isSuccess) return <AskedRow step={offer.step} said={askedSaid(ask.data)} />;

  return (
    <Body
      size="medium"
      component="li"
      data-offer={offer.case}
      data-step={offer.step}
      className="space-y-2 border border-yours bg-surface-container-low p-3"
    >
      <RaiseHead offer={offer} />
      <form
        aria-label={OFFERS.raise.form(offer.step)}
        className="space-y-2"
        onSubmit={(event) => {
          event.preventDefault();
          ask.mutate(raiseBody({ mode, amount, message, questions, draft }));
        }}
      >
        {choosing && <Questions questions={questions} context={formContextOf(runId, offer.step, draft, setDraft)} />}
        {choosing && <RecommendButton questions={questions} draft={draft} onDraft={setDraft} />}
        <TextField
          aria-label={choosing ? `A note to ${offer.step} beside the answers` : OFFERS.answer.field(offer.step)}
          multiline
          value={message}
          onChange={setMessage}
          placeholder={hint}
          supportingText={hint}
        />
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <AmountField
            aria-label={`The cap to raise ${offer.step} to, in dollars`}
            value={amount.trim() === '' ? null : Number(amount)}
            onAmount={(next) => setAmount(next === null ? '' : String(next))}
            className="w-36"
            inputClassName="font-mono"
          />
          <span title={left.length > 0 ? `Not answered: ${left.join(' · ')}` : undefined} className="inline-flex">
            <PendingButton
              pending={ask.isPending}
              variant="outlined"
              type="submit"
              isDisabled={left.length > 0 || (!choosing && !message.trim())}
            >
              {ask.isPending ? 'Asking…' : OFFERS.raise.button}
            </PendingButton>
          </span>
          <ModeChoice step={offer.step} name={`${field}-mode`} mode={mode} onMode={setMode} />
        </div>
      </form>
      {ask.isError && <Refusal error={ask.error} />}
    </Body>
  );
}

/** Its word, with the amounts; what it asks; and what its cap has to pass. */
const RaiseHead = ({ offer }: { offer: Raise }) => (
  <>
    <p className="break-words">
      <strong>{offer.step}</strong>{' '}
      <Body size="small" component="span" className="font-mono">
        {offer.message}
      </Body>
    </p>
    {offer.needs ? (
      <Asks data-asks needs={offer.needs} />
    ) : (
      <p data-asks className="break-words">
        {OFFERS.answer.said}
      </p>
    )}
    <Body size="small" className="break-words">
      Spends nothing more until its cap passes <span className="font-mono">{offer.said}</span>.
    </Body>
  </>
);

/**
 * What the try sends, beside its mode: the amount, where one was typed; and the answer: the answers to the questions the step asks as
 * data, in the order asked, the message their note and left out when empty; for one that asked in words, the message as typed.
 */
export const raiseBody = ({
  mode,
  amount,
  message,
  questions,
  draft,
}: {
  mode: AnswerMode;
  amount: string;
  message: string;
  questions: readonly Frozen<Question>[];
  draft: Draft;
}) => ({
  mode,
  ...(amount.trim() === '' ? {} : { budget: Number(amount) }),
  ...(questions.length ? { answers: answersFrom(questions, draft) } : {}),
  ...(questions.length && !message.trim() ? {} : { message }),
});
