/**
 * A step that signed off blocked asking questions as data, answered under the step (`QuestionsForm`): its questions, drawn by the one part
 * that draws a question (`Questions`, the catalog's), a note beside the answers and the button that sends them to the api, where they are
 * checked against what the step asks now and written in the package's words. Beside it, what the rows of the same section share: the words
 * a step asks in (`Asks`), `Use recommended` (`RecommendButton`) and a try just asked for (`AskedRow`).
 */
import { useWhose, WhoseDecision, FormField } from '@/components/look';
import { useId, useState } from 'react';
import type { Question } from 'ui/facts/closeoutParts';
import { askedSaid, type Answer } from '../../lib/asks';
import { OFFERS } from '../../lib/words';
import { answersFrom, recommendedDraft, recommendedOf, unanswered, type Draft } from 'ui/facts/question-draft/questionDraft';
import { formContextOf } from '../../lib/viewContext';
import { ANSWER_MODES, type AnswerMode, MODES, useAsk } from './Ask';
import { Markdown } from 'ui/parts';
import type { Frozen } from 'ui/facts/frozen';
import { Body, Button, Radio, RadioGroup } from 'ui/ds';
import { Questions } from 'ui/parts';
import { AskPress } from './AskPress';
import { Refusal } from 'ui/parts';

/**
 * A question a step asks, as its agent wrote it, in a box that scrolls once it is long: under `asks:`, which the CLI's `decide` puts before
 * it.
 */
export function Asks({ step, needs, ...data }: { step?: string; needs: string; 'data-asks'?: boolean; 'data-said'?: boolean }) {
  return (
    <div {...data} className="space-y-1">
      <p>
        {step && <strong>{step}</strong>}
        {step && ' '}asks:
      </p>{' '}
      <Markdown className="max-h-72 overflow-y-auto pr-1">{needs}</Markdown>
    </div>
  );
}

/**
 * `Use recommended`, beside the fields: it chooses each recommended option and leaves every other question as it was.
 * Nothing where no question recommends one.
 */
export function RecommendButton({
  questions,
  draft,
  onDraft,
}: {
  questions: readonly Frozen<Question>[];
  draft: Draft;
  onDraft: (next: Draft) => void;
}) {
  if (!questions.some((q) => recommendedOf(q).length)) return null;
  return (
    <Button variant="outlined" data-recommend-all onPress={() => onDraft(recommendedDraft(questions, draft))}>
      Use recommended
    </Button>
  );
}

/** A step whose try a person just asked for, as its row says it until the run is read again: the CLI `ls`'s note. */
export function AskedRow({ step, said }: { step: string; said: string }) {
  return (
    <Body size="medium" component="li" data-asked data-step={step} className="border border-outline-variant px-3 py-2">
      <strong>{step}</strong>{' '}
      <Body size="small" component="span" colorRole="on-surface-variant" data-note className="font-mono">
        {said}
      </Body>
    </Body>
  );
}

/** How the answers reach the step: its session continued, or a new one — a recheck files no session to read them. */
export function ModeChoice({
  name,
  step,
  mode,
  onMode,
}: {
  name: string;
  step: string;
  mode: AnswerMode;
  onMode: (m: AnswerMode) => void;
}) {
  return (
    <RadioGroup
      aria-label={`How to try ${step} again`}
      name={name}
      orientation="horizontal"
      value={mode}
      onChange={(m) => onMode(m as AnswerMode)}
      className="gap-x-3 gap-y-1"
    >
      {ANSWER_MODES.map((m) => (
        <Radio key={m} value={m}>
          {MODES[m]}
        </Radio>
      ))}
    </RadioGroup>
  );
}

/**
 * A step's questions, answered by choosing: nothing is chosen until the person chooses, or presses `Use recommended`, which
 * chooses each recommended option and leaves every other question as it was. `Answer and continue` waits until every question has a choice
 * or words, then asks for the try with the answers, a note beside them if one was written, as the CLI's `retry --message` would carry them
 * — the api checks them against what the step asks now, and its refusal is shown verbatim.
 */
export function QuestionsForm({ runId, offer }: { runId: string; offer: Extract<Answer, { case: 'answer' }> }) {
  const [draft, setDraft] = useState<Draft>({});
  const [note, setNote] = useState('');
  const [mode, setMode] = useState<AnswerMode>('continue');
  const field = useId();
  const whose = useWhose();
  const ask = useAsk(runId, offer.step, () => setNote(''));
  if (ask.isSuccess) return <AskedRow step={offer.step} said={askedSaid(ask.data)} />;
  const { decided } = whose;
  const left = unanswered(offer.questions, draft);
  return (
    <Body
      size="medium"
      component="li"
      data-offer={offer.case}
      data-questions
      data-step={offer.step}
      className="space-y-2 border border-yours bg-surface-container-low p-3"
    >
      <p data-said>
        <strong>{offer.step}</strong> asks {offer.questions.length === 1 ? 'a question' : `${offer.questions.length} questions`}
        {offer.needs && <span className="text-on-surface-variant">: {offer.needs}</span>}
      </p>
      <form
        id={`${field}-form`}
        aria-label={OFFERS.answer.form(offer.step)}
        className="space-y-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (decided)
            ask.mutate({ mode, answers: answersFrom(offer.questions, draft), ...(note.trim() ? { message: note } : {}), decided });
        }}
      >
        <Questions questions={offer.questions} context={formContextOf(runId, offer.step, draft, setDraft)} />
        <FormField
          hideLabel
          label={`A note to ${offer.step} beside the answers`}
          data-note-box
          area="medium"
          value={note}
          onChange={setNote}
          hint={OFFERS.answer.note}
        />
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <ModeChoice name={`${field}-mode`} step={offer.step} mode={mode} onMode={setMode} />
          <AskPress
            form={`${field}-form`}
            pending={ask.isPending}
            held={left.length > 0 || decided === null}
            why={left.length > 0 ? `Not answered: ${left.join(' · ')}` : undefined}
            quiet={Boolean(offer.blocking)}
            aside={<WhoseDecision whose={whose} isDisabled={ask.isPending} />}
          >
            {OFFERS.answer.button}
          </AskPress>
          <RecommendButton questions={offer.questions} draft={draft} onDraft={setDraft} />
        </div>
      </form>
      {ask.isError && <Refusal error={ask.error} />}
    </Body>
  );
}
