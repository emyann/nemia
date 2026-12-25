/**
 * A step waiting at its gate, as the one component every place draws it with: who asks and what it cost, the step's one line, the files
 * it handed on, what there is to do, the questions, what it hands on, the budgets, the person's earlier answer, what the steps after it
 * wait for, then their word and the one press, with Send back beside it. The place says only which of those sections it draws
 * (`SECTIONS`), so no page composes a gate of its own.
 *
 * Approve files the steps after the gate, each handed the words under `## Approved` (the CLI's `approve --message`), with the answers to
 * what the step asks, the caps the person changed and the changes they declined or, of those that widen access, accepted
 * (`approvalBody`). Send back asks the gated step's next try with an objection, continuing its session or in a new one (the CLI's `retry
 * --message`, `sendBackBody`). Each is the api's (`approveStep`, `askTry`); its refusal shows beside the button that made it, verbatim,
 * the words still in the box. Once the api has taken either, the gate says what the next pass does with it (`takenOf`).
 *
 * The recommended option of each question is chosen as the gate opens, so a person who agrees answers with the press; a question that
 * recommends none holds it. A send-back carries the answers once the person has changed one, and none until then: what they never touched
 * is not their word on a try they refuse. What was typed belongs to one try: the next one opens a gate of its own.
 */
import { useContext, useState, type ReactNode } from 'react';
import { type Question } from '../../lib/api/tries.ts';
import { type QuestionAnswer, type RetryMode } from '../../lib/api/asks.ts';
import type { RunDetail, StepView } from '../../lib/runView';
import { askedIn, askedSaid } from '../../lib/asks';
import { titleOf } from '../../lib/factory';
import { pressOf, standingOf } from '../../lib/gatePress.ts';
import { type PartHead, stepPartOf } from '../../lib/stepPart';
import { useNow } from '../../lib/useNow';
import { useUnchecked } from '../../lib/useUnchecked';
import { Answered, useAsk } from './Ask';
import { QuestionSeries } from './Questions';
import { answersFrom, recommendedDraft, recommendedOf, unanswered, type Draft } from '../../lib/question-draft/questionDraft.ts';
import { when } from '../step/Facts';
import { useApprove } from '../../lib/useApprove';
import type { AskPlace, AskView } from '../../lib/askStands';
import type { Frozen } from '../../lib/frozen';
import { budgetsGiven, GateBudgetRows, GateBudgetTable, type Amounts, type GateBudgets, type GivenBudget } from './GateBudgets';
import { acceptedOf, declinedOf, GateChangeRows, keyOf, unansweredOf, widens, type GateChanges, type Unchecked } from './GateChanges';
import { WaitRow, DoRow } from './AskRows';
import { GateAnswer } from './GateAnswer';
import { GateFiles } from './GateFiles';
import { GateHandsOn } from './GateHandsOn';
import { GateHead } from './GateHead';
import { GateRole } from './GateRole';
import { GateSection } from './GateSection';
import { GateToDo } from './GateToDo';
import { GateWord } from './GateWord';
import { Body, Label } from '@/components/ui/ds';
import { Actor } from '../actor/Actor';

/** A gated step's gate, as its object's status holds it. */
type StepGate = NonNullable<StepView['gate']>;
/** A person's approval of the try a gated step is on. */
type StepApproval = NonNullable<StepGate['approval']>;

/** Where a gate is drawn: the Approve sheet, the run's page, Nemia's chat, or the step's own part. */
export type GatePlace = 'sheet' | 'page' | 'chat' | 'part';

/** The parts of a gate a place may leave out, since it says them already. */
type Told = 'head' | 'title' | 'files' | 'hands-on' | 'answer';

/** What each place draws beside what every gate asks: the run's page has the title, and the step's part all five. */
const SECTIONS: Record<GatePlace, ReadonlySet<Told>> = {
  sheet: new Set(['head', 'title', 'files', 'hands-on', 'answer']),
  page: new Set(['head', 'files', 'hands-on', 'answer']),
  chat: new Set(['head', 'title', 'files', 'hands-on', 'answer']),
  part: new Set(),
};

type GateProps = {
  run: RunDetail;
  step: StepView;
  place: GatePlace;
  /** What closes the sheet the gate is in, drawn in its head; none on a page. */
  onClose?: () => void;
  /** The instant its waiting is said at, else the clock, read again every 30 seconds. */
  now?: Date;
};

/**
 * The gate of `step` in `run`, as `place` draws it, a new one for each try.
 * @param props The run's view and its gated step, the place that draws the gate, what closes the sheet it is in, where it is in one, and
 *   the instant its waiting is said at, the clock where none is given.
 */
export function Gate(props: GateProps) {
  return <GateOfTry key={`${props.step.name}/${props.step.current?.try ?? 0}`} {...props} />;
}

/** The steps that wait on the gate, filed or routed to once it is approved. */
const nextOf = (run: RunDetail, step: string) =>
  run.graph.edges.filter((e) => (e.kind === 'after' || e.kind === 'route') && e.from === step).map((e) => e.to);

/** Why Approve waits, a line each: the questions not answered, the caps with no amount, and the changes that widen access unanswered. */
const approveWaits = (left: readonly string[], unread: readonly string[], open: readonly string[]) => [
  ...(left.length > 0 ? [`Not answered: ${left.join(' · ')}`] : []),
  ...(unread.length > 0 ? [`No amount above $0 for: ${unread.join(' · ')}`] : []),
  ...(open.length > 0 ? [`Say yes or no to what widens access: ${open.join(' · ')}`] : []),
];

/** What the questions' section says beside its heading. */
const decideNote = (questions: readonly Frozen<Question>[]) => {
  if (questions.length === 0) return 'Nothing open: it asks you nothing';
  const count = `${questions.length} question${questions.length === 1 ? '' : 's'}`;
  return questions.some((q) => recommendedOf(q).length > 0) ? `${count} · its picks are marked` : count;
};

/** The questions the step asks, or that it asks none. */
function Decide({ questions, draft, onDraft }: { questions: readonly Frozen<Question>[]; draft: Draft; onDraft: (next: Draft) => void }) {
  return (
    <GateSection name="decide" title="Decide" note={decideNote(questions)}>
      {questions.length > 0 && (
        <div data-gate-questions className="space-y-6">
          <QuestionSeries plain questions={questions} draft={draft} onDraft={onDraft} />
        </div>
      )}
    </GateSection>
  );
}

/** The changes as the press reads them: what each does, and how it stands as the person has answered so far. */
const pressChanges = (changes: Frozen<GateChanges>, unchecked: Unchecked, accepted: Unchecked) =>
  changes.map((c) => ({
    kind: c.kind,
    action: c.action,
    standing: standingOf(widens(c), unchecked.has(keyOf(c)), accepted.has(keyOf(c))),
  }));

/** The asks of one kind, in the order the step wrote them. */
const asksOf = (asks: readonly AskView[] | undefined, kind: AskView['kind']) => (asks ?? []).filter((ask) => ask.kind === kind);

/** The waits of a step, a line each. */
function Waits({ waits, place }: { waits: readonly AskView[]; place: AskPlace }) {
  return (
    <ul className="space-y-3">
      {waits.map((ask) => (
        <li key={ask.name}>
          <WaitRow ask={ask} place={place} />
        </li>
      ))}
    </ul>
  );
}

/** What stands above what the gate asks: its head, or, where its place draws one of its own, the role the gate names alone. */
function GateTop({ run, step, place, head, onClose }: Omit<GateProps, 'now'> & { head: PartHead }) {
  const shows = SECTIONS[place];
  if (shows.has('head'))
    return <GateHead run={run} step={step} head={head} title={shows.has('title') ? titleOf(run) : null} onClose={onClose} />;
  return step.gate?.role ? <GateRole run={run} role={step.gate.role} className="pb-5" /> : null;
}

/** The section of what the steps after the gate wait for: none where they wait for nothing. */
function GateWaits({ waits }: { waits: readonly AskView[] }) {
  if (waits.length === 0) return null;
  return (
    <GateSection name="waits" title="What it waits for" quiet>
      <Waits waits={waits} place="gate" />
    </GateSection>
  );
}

/** The gate of one try: what the person has answered so far, and what each press sends of it. */
function GateOfTry({ run, step, place, onClose, now }: GateProps) {
  const questions = askedIn(step.closeout);
  const budgets = step.gate?.budgets?.from === 'proposed' ? step.gate.budgets : null;
  const changes = step.gate?.changes ?? [];
  const things = asksOf(step.stepAsks, 'do');
  const waits = asksOf(step.stepAsks, 'wait');
  const [draft, setDraft] = useState<Draft>(() => recommendedDraft(questions, {}));
  const [touched, setTouched] = useState(false);
  const [unchecked, setUnchecked] = useState<Unchecked>(new Set());
  const [accepted, setAccepted] = useState<Unchecked>(new Set());
  const [amounts, setAmounts] = useState<Amounts>({});
  const answered = useContext(Answered);
  const approval = useApprove(run.id, step.name, { onApproved: () => answered?.() });
  const sendBack = useAsk(run.id, step.name, () => undefined);
  const ticking = useNow(30_000);
  const part = stepPartOf(run, step.name, now ?? new Date(ticking), undefined, useUnchecked());
  if (approval.isSuccess) return <GateTaken step={step.name} taken={takenOf({ approved: approval.data.try }, step.name)} />;
  if (sendBack.isSuccess) return <GateTaken step={step.name} taken={takenOf({ asked: sendBack.data, step: step.name }, step.name)} />;

  const shows = SECTIONS[place];
  const { given, unread } = budgetsGiven(budgets, amounts);
  const press = pressOf(questions.length > 0, pressChanges(changes, unchecked, accepted), waits);
  const open = new Set(unansweredOf(changes, unchecked, accepted));
  const said = { step: step.name, to: step.name, questions, draft: touched ? draft : {} };
  return (
    <Body size="medium" component="div" className="contents">
      <section aria-label={`The gate of ${step.name}`} data-gate="awaiting" data-gate-place={place} className="@container/gate min-w-0">
        <GateTop run={run} step={step} place={place} head={part.head} onClose={onClose} />
        {shows.has('files') && <GateFiles run={run.id} step={step} />}
        {changes.length + things.length > 0 && (
          <GateToDo
            things={things}
            at={{ run: run.id, step: step.name, try: step.current?.try ?? 1 }}
            changes={changes}
            unchecked={unchecked}
            accepted={accepted}
            onAnswer={(no, yes) => {
              setUnchecked(no);
              setAccepted(yes);
            }}
          />
        )}
        <Decide
          questions={questions}
          draft={draft}
          onDraft={(next) => {
            setDraft(next);
            setTouched(true);
          }}
        />
        {shows.has('hands-on') && part.gave !== 'none' && (
          <GateHandsOn run={run.id} step={step} gave={part.gave} next={nextOf(run, step.name)} />
        )}
        {budgets && <GateBudgetTable budgets={budgets} amounts={amounts} onAmounts={setAmounts} />}
        {shows.has('answer') && <GateAnswer step={step} />}
        <GateWaits waits={waits} />
        <GateWord
          step={step.name}
          press={press}
          waits={approveWaits(
            unanswered(questions, draft),
            unread,
            changes.filter((c) => open.has(keyOf(c))).map((c) => c.title),
          )}
          declined={changes.filter((c) => unchecked.has(keyOf(c))).map((c) => c.title)}
          approving={approval}
          onApprove={(words) =>
            approval.mutate(approvalBody(questions, draft, words, given, declinedOf(changes, unchecked), acceptedOf(changes, accepted)))
          }
          back={{
            waits: sendBackWaits(said),
            bare: sendBackBody({ ...said, mode: 'continue', objection: '' }).answers !== undefined,
            sending: sendBack,
            onSend: (objection, mode) => sendBack.mutate(sendBackBody({ ...said, mode, objection })),
          }}
        />
      </section>
    </Body>
  );
}

/**
 * What an approval sends: the answers to the questions the step asks, where it asks any, in the order asked; and the words, where any were
 * written — beside answers, their note; and the budgets the person changed (`budgetsGiven`), where they changed any, and no `budgets` at
 * all where they changed none, so the package writes the step's proposal as it stands.
 *
 * @param questions the questions the step asks, none where it asks none
 * @param draft what the person chose and wrote for each question
 * @param words the words written beside the approval, empty where none
 * @param given the budgets the person changed, none where they changed none
 * @param declined the changes the person unchecked at the gate, none where they unchecked none
 * @param accepted the changes that widen access the person said yes to, none where they said yes to none
 */
export const approvalBody = (
  questions: readonly Frozen<Question>[],
  draft: Draft,
  words: string,
  given: readonly GivenBudget[] = [],
  declined: readonly { node: string; name: string }[] = [],
  accepted: readonly { node: string; name: string }[] = [],
) => ({
  ...(questions.length ? { answers: answersFrom(questions, draft) } : {}),
  ...(words.trim() ? { message: words } : {}),
  ...(given.length ? { budgets: given.map(({ step, usd }) => ({ step, usd })) } : {}),
  ...(declined.length ? { declined: [...declined] } : {}),
  ...(accepted.length ? { accepted: [...accepted] } : {}),
});

/**
 * The questions a send-back waits on, since the answers go all or none: those left unanswered once some are answered, where it goes to the
 * gated step itself — none while nothing is answered, or everything, and none where it goes to another step.
 */
export const sendBackWaits = ({
  step,
  to,
  questions,
  draft,
}: {
  step: string;
  to: string;
  questions: readonly Frozen<Question>[];
  draft: Draft;
}) => {
  const left = unanswered(questions, draft);
  return (to === step && left.length < questions.length ? left : []) satisfies string[];
};

/**
 * What a send-back sends: the step it names and how, with the objection as its message. Sent to the gated step itself where it asks
 * questions and every one is answered, it carries the answers too, the objection then their note and left out when empty; to another
 * step, or with any question unanswered, no answers at all.
 */
export const sendBackBody = ({
  step,
  to,
  mode,
  objection,
  questions,
  draft,
}: {
  step: string;
  to: string;
  mode: RetryMode;
  objection: string;
  questions: readonly Frozen<Question>[];
  draft: Draft;
}) => {
  const answered = to === step && questions.length > 0 && unanswered(questions, draft).length === 0;
  if (!answered)
    return { mode, message: objection, step: to } satisfies {
      mode: RetryMode;
      step: string;
      message?: string;
      answers?: QuestionAnswer[];
    } as { mode: RetryMode; step: string; message?: string; answers?: QuestionAnswer[] };
  return { mode, step: to, answers: answersFrom(questions, draft), ...(objection.trim() ? { message: objection } : {}) } satisfies {
    mode: RetryMode;
    step: string;
    message?: string;
    answers?: QuestionAnswer[];
  } as { mode: RetryMode; step: string; message?: string; answers?: QuestionAnswer[] };
};

/** A gate once a person's word is taken (`takenOf`): the step it was about, and what the next tick does with it. */
function GateTaken({ step, taken }: { step: string; taken: { named: string; said: string } }) {
  return (
    <Body size="medium" component="div" className="contents">
      <section aria-label={`The gate of ${step}`} data-gate="taken" className="py-2">
        <strong>{taken.named}</strong>{' '}
        <Body size="small" component="span" data-note className="font-mono">
          {taken.said}
        </Body>
      </section>
    </Body>
  );
}

/**
 * What a gate says the moment a person's word is taken, until the run is read again and the step's own note says it: the step the word was
 * about, and what the next tick does with it.
 *
 * An approval is about the gated step, and what follows it is filed. A send-back is about the step whose try was asked for.
 *
 * @param taken what the api took: an approval, or an ask for a try of some step
 * @param step the gated step
 */
export const takenOf = (taken: { approved: number } | { asked: { try: number; stopFirst: boolean }; step: string }, step: string) =>
  'approved' in taken ? { named: step, said: `approved try ${taken.approved}` } : { named: taken.step, said: askedSaid(taken.asked) };

/**
 * A gated step's gate as a word, for its facts: approved, awaiting approval, or where it holds — once the step has signed off.
 * The package's own refusal says it the same way (`approvalRefusal` in agent-orchestrator).
 *
 * @param gate the step's gate
 */
export const gateWord = (gate: StepGate) =>
  gate.approval ? `approved, try ${gate.approval.try}` : gate.awaiting ? 'awaiting approval' : 'holds once it has signed off';

/** What an approval's asks are headed by, parted from what is above them by a hairline. */
function AskedAfter({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="space-y-3 border-t border-outline-variant pt-3">
      <Label size="medium" component="h3" colorRole="on-surface-variant">
        {title}
      </Label>
      {children}
    </section>
  );
}

/**
 * A gated step's approval, under the step: the try approved, when, and the words given with it, as the person wrote them — what every step
 * after the gate is handed under `## Approved` — then what the step asks around its gate as it stands now, a thing still to do ticked here
 * as at the gate, then the caps the approval set and the changes it left. One slot of what holds it, with no box of its own.
 * @param props.run The run's id, where a thing to do is ticked.
 * @param props.step The step's name.
 * @param props.approval The approval.
 * @param props.asks What the step asks around its gate; none where it asks nothing.
 * @param props.budgets The step's gate's budgets: drawn once they are the caps the approval set (`from: 'approved'`).
 * @param props.changes The step's gate's changes, each declined one said so.
 */
export function Approved({
  run,
  step,
  approval,
  asks,
  budgets,
  changes,
}: {
  run: string;
  step: string;
  approval: StepApproval;
  asks?: readonly AskView[] | undefined;
  budgets?: Frozen<GateBudgets> | null;
  changes?: Frozen<GateChanges> | null;
}) {
  const things = asksOf(asks, 'do');
  const waits = asksOf(asks, 'wait');
  return (
    <Body size="medium" component="div" className="contents">
      <section
        aria-label={`The approval of ${step}`}
        data-approval={approval.try}
        className="@container/gate min-w-0 space-y-3 text-on-surface-variant"
      >
        <div className="space-y-1">
          <p>
            <span className="font-medium text-on-surface">Approved</span>{' '}
            <span className="text-on-surface-variant">
              try {approval.try}, {when(approval.at)} · {approval.message === null ? 'handed the approval' : 'handed your words'}
            </span>
          </p>
          <Actor actor={approval.actor} />
          {approval.message === null ? (
            <p data-words="none" className="text-on-surface-variant">
              with no words
            </p>
          ) : (
            <p data-words className="whitespace-pre-wrap break-words">
              {approval.message}
            </p>
          )}
        </div>
        {things.length > 0 && (
          <AskedAfter title="For you to do">
            <ul className="space-y-4">
              {things.map((ask) => (
                <li key={ask.name}>
                  <DoRow ask={ask} at={{ run, step, try: approval.try }} />
                </li>
              ))}
            </ul>
          </AskedAfter>
        )}
        {waits.length > 0 && (
          <AskedAfter title="It waits for">
            <Waits waits={waits} place="after" />
          </AskedAfter>
        )}
        {budgets?.from === 'approved' && <GateBudgetRows step={step} budgets={budgets} />}
        {changes && changes.length > 0 && <GateChangeRows step={step} changes={changes} />}
      </section>
    </Body>
  );
}
