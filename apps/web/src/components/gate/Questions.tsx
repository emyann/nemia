/**
 * A closeout's questions, as data (`StepCloseout.questions`, decoded by agent-orchestrator's question/question.ts), drawn by one part, a
 * series of questions (`QuestionSeries`): each question a section of its own, each option a tile with its label for title and what it
 * means under it, the agent's recommendation tagged, a question that takes one answer drawn with radio tiles and one that takes several
 * with check tiles. Answered, it adds the two ways out the board supplies on every question, as the Agent SDK's question tool supplies
 * "Other" itself: "Something else", which needs the person's words, and "None of these", which stands without them. A box for words
 * opens only under a way out taken, or once asked for beside a choice. Read-only, it draws the same sections, no control in them.
 *
 * It answers under a step that signed off blocked asking them (`QuestionsForm`), at the gate of a step that asks them (`Gate`), and on
 * the row that raises a blocked step's budget (`RaiseRow`); each sends the answers to the api, where they are checked against what the
 * step asks now and written in the package's words.
 */
import { useEffect, useId, useRef, useState } from 'react';
import type { Question } from '../../lib/api/tries.ts';
import type { RetryMode } from '../../lib/api/asks.ts';
import { askedSaid, type Answer } from '../../lib/asks';
import { OFFERS, SERIES } from '../../lib/words';
import {
  answersFrom,
  chosenDraft,
  entryOf,
  recommendedDraft,
  recommendedOf,
  unanswered,
  wayDraft,
  wordsDraft,
  type Draft,
  type WayOut,
} from '../../lib/question-draft/questionDraft.ts';
import { MODES, Refusal, useAsk } from './Ask';
import { OptionTitle, QuestionHead, QuestionsRead } from './QuestionsRead';
import { Markdown } from '../markdown/Markdown';
import type { Frozen } from '../../lib/frozen';
import { Body, Button, Checkbox, Radio, RadioGroup, TextField, Title } from '@/components/ui/ds';
import { cn } from '../../lib/utils';
import { CheckTile, CheckTileGroup, Pending, RadioTile, RadioTileGroup } from '@/components/look';

/** The value a way out's tile holds in its question's group; an option's is `option:<its place>`, so no label an agent wrote meets it. */
const WAY_VALUE: Record<WayOut, string> = { else: 'way:else', none: 'way:none' };

/** The two ways out, in the order every question offers them. */
const WAYS = ['else', 'none'] as const;

/** The value of the option at `i` in its question's group. */
const optionValue = (i: number) => `option:${i}`;

/** What a press on the tile of `value` names in `q`: a way out, or an option's label. */
const pressedOf = (q: Frozen<Question>, value: string) =>
  (value === WAY_VALUE.else
    ? { way: 'else' }
    : value === WAY_VALUE.none
      ? { way: 'none' }
      : { label: q.options[Number(value.slice('option:'.length))]?.label ?? '' }) satisfies { way: WayOut } | { label: string } as
    | { way: WayOut }
    | { label: string };

/** The two ways out under a grid of tiles, across it, each the kit's `Way`: quiet, since each is for the case where no tile fits. */
const QuietWays = ({ Way }: { Way: typeof Radio | typeof Checkbox }) => (
  <div className="col-span-full flex flex-wrap gap-x-6">
    {WAYS.map((way) => (
      <Way key={way} value={WAY_VALUE[way]} data-way={way}>
        {SERIES.ways[way].title}
      </Way>
    ))}
  </div>
);

/**
 * The tiles of one question: its options, then the two ways out, as radio tiles where it takes one and check tiles where it takes any;
 * `plain`, the options two by two where there is the room and the ways out as plain radios or boxes under them.
 */
function QuestionTiles({
  q,
  draft,
  onDraft,
  plain,
}: {
  q: Frozen<Question>;
  draft: Draft;
  onDraft: (next: Draft) => void;
  plain: boolean;
}) {
  const { chose, way } = entryOf(draft, q.title);
  const recommended = recommendedOf(q);
  const options = q.options.map((o, i) => ({
    value: optionValue(i),
    label: o.label,
    title: <OptionTitle label={o.label} recommended={recommended.includes(o.label)} />,
    description: o.meaning,
    marks: { 'data-option': o.label },
  }));
  const ways = WAYS.map((w) => ({
    value: WAY_VALUE[w],
    title: SERIES.ways[w].title,
    description: SERIES.ways[w].line,
    marks: { 'data-way': w },
  }));
  if (!q.multiple) {
    return (
      <RadioTileGroup
        aria-label={q.title}
        layout={plain ? 'grid' : 'column'}
        value={way ? WAY_VALUE[way] : (options.find((o) => o.label === chose[0])?.value ?? null)}
        onChange={(value) => {
          const pressed = pressedOf(q, value);
          onDraft('way' in pressed ? wayDraft(draft, q, pressed.way, true) : chosenDraft(draft, q, pressed.label, true));
        }}
      >
        {(plain ? options : [...options, ...ways]).map((t) => (
          <RadioTile key={t.value} value={t.value} title={t.title} description={t.description} {...t.marks} />
        ))}
        {plain && <QuietWays Way={Radio} />}
      </RadioTileGroup>
    );
  }
  const value = [...options.filter((o) => chose.includes(o.label)).map((o) => o.value), ...(way ? [WAY_VALUE[way]] : [])];
  return (
    <CheckTileGroup
      aria-label={q.title}
      layout={plain ? 'grid' : 'column'}
      value={value}
      onChange={(next) => {
        const added = next.find((v) => !value.includes(v));
        const changed = added ?? value.find((v) => !next.includes(v));
        if (changed === undefined) return;
        const pressed = pressedOf(q, changed);
        const on = added !== undefined;
        onDraft('way' in pressed ? wayDraft(draft, q, pressed.way, on) : chosenDraft(draft, q, pressed.label, on));
      }}
    >
      {(plain ? options : [...options, ...ways]).map((t) => (
        <CheckTile key={t.value} value={t.value} title={t.title} description={t.description} {...t.marks} />
      ))}
      {plain && <QuietWays Way={Checkbox} />}
    </CheckTileGroup>
  );
}

/**
 * The person's words on one question: a box under a way out taken, or beside a choice once asked for by `Add your words`; else only the
 * offer to add them.
 */
function QuestionWords({ q, draft, onDraft }: { q: Frozen<Question>; draft: Draft; onDraft: (next: Draft) => void }) {
  const { own, way } = entryOf(draft, q.title);
  const [asked, setAsked] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (asked) box.current?.querySelector('textarea')?.focus();
  }, [asked]);
  if (!way && !asked && own === '') {
    return (
      <Button variant="outlined" data-add-words onPress={() => setAsked(true)}>
        {SERIES.addWords}
      </Button>
    );
  }
  const hint = way ? SERIES.ways[way].words : SERIES.beside;
  return (
    <div ref={box}>
      <TextField
        aria-label={SERIES.words(q.title)}
        data-own
        multiline
        value={own}
        onChange={(words) => onDraft(wordsDraft(draft, q, words))}
        placeholder={hint}
        supportingText={hint}
      />
    </div>
  );
}

/** A question's head with no box around it: its number and title on one line, its body, and that it takes several where it does. */
function PlainHead({ q, n }: { q: Frozen<Question>; n: number }) {
  return (
    <div className="space-y-1">
      <Title size="small" component="p" className="break-words text-on-surface">
        {n}. {q.title}
      </Title>
      <Markdown className="text-on-surface-variant">{q.body}</Markdown>
      {q.multiple && (
        <Body size="small" component="p" data-takes="any" colorRole="on-surface-variant">
          {SERIES.takesAny}
        </Body>
      )}
    </div>
  );
}

/** One question to answer: its head, its tiles and its ways out, and the person's words where they give some; `plain`, in no box. */
function QuestionAnswer({
  q,
  n,
  draft,
  onDraft,
  plain,
}: {
  q: Frozen<Question>;
  n: number;
  draft: Draft;
  onDraft: (next: Draft) => void;
  plain: boolean;
}) {
  return (
    <fieldset data-question={q.title} className={cn('min-w-0 space-y-3', !plain && 'border border-outline-variant p-3')}>
      <legend className="sr-only">{`${SERIES.eyebrow(n)}: ${q.title}`}</legend>
      {plain ? <PlainHead q={q} n={n} /> : <QuestionHead q={q} n={n} />}
      <QuestionTiles q={q} draft={draft} onDraft={onDraft} plain={plain} />
      <QuestionWords q={q} draft={draft} onDraft={onDraft} />
    </fieldset>
  );
}

/**
 * A series of questions, in the order asked, numbered from one: answered where `onDraft` is given, each question with its ways out;
 * read-only where it is not, under the field's name unless `headed` is false, with no control in it. `plain` draws each to answer with no
 * box of its own, its tiles in a grid, for a caller whose own frame holds the series (the gate).
 */
export function QuestionSeries({
  questions,
  draft = {},
  onDraft,
  field,
  headed = true,
  plain = false,
}: {
  questions: readonly Frozen<Question>[];
  draft?: Draft;
  onDraft?: (next: Draft) => void;
  field?: string;
  headed?: boolean;
  plain?: boolean;
}) {
  if (!onDraft) return <QuestionsRead field={field} headed={headed} questions={questions} />;
  return questions.map((q, i) => <QuestionAnswer key={q.title} q={q} n={i + 1} draft={draft} onDraft={onDraft} plain={plain} />);
}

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
function ModeChoice({ name, step, mode, onMode }: { name: string; step: string; mode: RetryMode; onMode: (m: RetryMode) => void }) {
  return (
    <RadioGroup
      aria-label={`How to try ${step} again`}
      name={name}
      orientation="horizontal"
      value={mode}
      onChange={(m) => onMode(m as RetryMode)}
      className="gap-x-3 gap-y-1"
    >
      {(['continue', 'fresh'] as const).map((m) => (
        <Radio key={m} value={m}>
          {MODES[m]} <code className="text-on-surface-variant">--{m}</code>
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
  const [mode, setMode] = useState<RetryMode>('continue');
  const field = useId();
  const ask = useAsk(runId, offer.step, () => setNote(''));
  if (ask.isSuccess) return <AskedRow step={offer.step} said={askedSaid(ask.data)} />;
  const left = unanswered(offer.questions, draft);
  return (
    <Body
      size="medium"
      component="li"
      data-offer={offer.case}
      data-kind={offer.kind}
      data-questions
      data-step={offer.step}
      className="space-y-2 border border-yours bg-surface-container-low p-3"
    >
      <p data-said>
        <strong>{offer.step}</strong> asks {offer.questions.length === 1 ? 'a question' : `${offer.questions.length} questions`}
        {offer.needs && <span className="text-on-surface-variant">: {offer.needs}</span>}
      </p>
      <form
        aria-label={OFFERS.answer.form(offer.step)}
        className="space-y-2"
        onSubmit={(event) => {
          event.preventDefault();
          ask.mutate({ mode, answers: answersFrom(offer.questions, draft), ...(note.trim() ? { message: note } : {}) });
        }}
      >
        <QuestionSeries questions={offer.questions} draft={draft} onDraft={setDraft} />
        <TextField
          aria-label={`A note to ${offer.step} beside the answers`}
          data-note-box
          multiline
          value={note}
          onChange={setNote}
          placeholder={OFFERS.answer.note}
          supportingText={OFFERS.answer.note}
        />
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <span title={left.length > 0 ? `Not answered: ${left.join(' · ')}` : undefined} className="inline-flex">
            <Button
              icon={ask.isPending ? Pending : undefined}
              variant="outlined"
              type="submit"
              isDisabled={ask.isPending || left.length > 0}
            >
              {ask.isPending ? 'Asking…' : OFFERS.answer.button}
            </Button>
          </span>
          <RecommendButton questions={offer.questions} draft={draft} onDraft={setDraft} />
          <ModeChoice name={`${field}-mode`} step={offer.step} mode={mode} onMode={setMode} />
        </div>
      </form>
      {ask.isError && <Refusal error={ask.error} />}
    </Body>
  );
}
