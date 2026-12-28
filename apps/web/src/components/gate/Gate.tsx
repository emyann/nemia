/**
 * A step waiting at its gate, as the one component every place draws it with: who asks and what it cost, the step's one line, the files
 * the gate asks a yes for, those the step handed on, what there is to do, the questions, what it hands on, the budgets, the person's
 * earlier answer, what the steps after it wait for, then their word and the one press, with Send back beside it. The place says only which
 * of those sections it draws (`SECTIONS`), so no page composes a gate of its own.
 *
 * Approve files the steps after the gate, each handed the words under `## Approved` (the CLI's `approve --message`), with the answers to
 * what the step asks, the caps the person changed and the changes they declined or, of those that widen access, accepted
 * (`approvalBody`). Send back asks the gated step's next try with an objection, continuing its session or in a new one (the CLI's `retry
 * --message`, `sendBackBody`). Each is the api's (`approveStep`, `askTry`); its refusal shows beside the button that made it, verbatim,
 * the words still in the box. Once the api has taken either, the gate says what the next pass does with it (`takenOf`).
 *
 * The recommended option of each question is chosen as the gate opens, so a person who agrees answers with the press; a question that
 * recommends none holds it. The answers in progress are the one draft of the gate's try (`useGateDraft`), so a question answered
 * wherever else it is drawn is answered here, and this press sends it. A send-back carries the answers once the person has changed one,
 * and none until then: what they never touched is not their word on a try they refuse.
 *
 * At a gate that asks a yes for files the one press sends every answer together, and this alone says when it goes: it waits while a file
 * is left, approves where each is accepted, and sends the work back where one is declined, with the words and no answer, budget or change
 * beside them. Send back, until a file is declined or all are accepted, declines each not accepted. A viewer who cannot hold the gate's
 * role reads all it asks and is given nothing to press (`useFileAnswers`). What was typed belongs to one try: the next one opens a gate
 * of its own, and it always asks about its current one, whichever the address shows.
 */
import type { ReactNode } from 'react';
import { type Question } from '../../lib/closeoutParts.ts';
import { type RunDetail, type StepView } from '../../lib/runView';
import { titleOf } from '../../lib/factory';
import { type PartHead, stepPartOf } from '../../lib/stepPart';
import { useNow } from '../../lib/useNow';
import { useUnchecked } from '../../lib/useUnchecked';
import { recommendedOf } from '../../lib/question-draft/questionDraft.ts';
import { when } from '../step/StepFacts';
import { useViewContext } from '../../lib/useViewContext';
import type { ViewContext } from '../../lib/viewContext';
import type { AskView } from '../../lib/askStands';
import type { Frozen } from '../../lib/frozen';
import { GateBudgetRows, type GateBudgets } from './GateBudgets';
import { GateChangeRows, type GateChanges } from './GateChanges';
import { DoRow } from './AskRows';
import { GateAnswer } from './GateAnswer';
import { Asked, Budgets } from './GateAsked';
import { GateSays, GateTaken, GateWaits, Waits } from './GateAside';
import { GateFiles } from './GateFiles';
import { GateHandsOn } from './GateHandsOn';
import { GateHead } from './GateHead';
import { asksOf, GateHeld, useHeldGate } from './GateHeld';
import { GateOwed } from './GateOwed';
import { GateRole } from './GateRole';
import { GateSection } from './GateSection';
import { Body, Label } from 'ui/ds';
import { Questions } from '@/components/catalog';
import { Actor } from '@/components/look';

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
 * @param props.run The run's view.
 * @param props.step Its gated step.
 * @param props.place The place that draws the gate.
 * @param props.onClose What closes the sheet it is in, where it is in one.
 * @param props.now The instant its waiting is said at, the clock where none is given.
 */
export function Gate({ run, step, ...drawn }: GateProps) {
  return (
    <GateHeld run={run} step={step}>
      <GateOfTry key={step.current?.try ?? 0} {...drawn} />
    </GateHeld>
  );
}

/**
 * The steps after `step`, filed or routed to once it is done, and once its gate is approved where it has one.
 * @param run The run, for its graph.
 * @param step The step's name.
 */
export const nextOf = (run: RunDetail, step: string) =>
  run.graph.edges.filter((e) => (e.kind === 'after' || e.kind === 'route') && e.from === step).map((e) => e.to);

/** What the questions' section says beside its heading. */
const decideNote = (questions: readonly Frozen<Question>[]) => {
  if (questions.length === 0) return 'Nothing open: it asks you nothing';
  const count = `${questions.length} question${questions.length === 1 ? '' : 's'}`;
  return questions.some((q) => recommendedOf(q).length > 0) ? `${count} · its picks are marked` : count;
};

type DecideProps = { questions: readonly Frozen<Question>[]; asksFiles: boolean; answers: boolean; context: ViewContext };

/**
 * The questions the step asks, answered or, for a viewer who may not, read; or that it asks none, said to who may answer a gate that asks
 * a yes for no file, since one that does asks something.
 */
function Decide({ questions, asksFiles, answers, context }: DecideProps) {
  if (questions.length === 0 && (asksFiles || !answers)) return null;
  return (
    <GateSection name="decide" title={answers ? 'Decide' : 'Questions'} note={answers ? decideNote(questions) : undefined}>
      {questions.length > 0 && (
        <div data-gate-questions>
          <Questions questions={questions} context={context} />
        </div>
      )}
    </GateSection>
  );
}

/** What stands above what the gate asks: its head, or, where its place draws one of its own, the role the gate names alone. */
function GateTop({ run, step, place, head, onClose }: Omit<GateProps, 'now'> & { head: PartHead }) {
  const shows = SECTIONS[place];
  if (shows.has('head'))
    return <GateHead run={run} step={step} head={head} title={shows.has('title') ? titleOf(run) : null} onClose={onClose} />;
  return step.gate?.role ? <GateRole run={run} role={step.gate.role} className="pb-5" /> : null;
}

/** The gate held around this (`GateHeld`), in one column: what `place` draws of it, or what the api has taken of it. */
function GateOfTry({ place, onClose, now }: Omit<GateProps, 'run' | 'step'>) {
  const { run, step, so, owed, hears, sending } = useHeldGate();
  const context = useViewContext(run, step, sending.taken !== null, null);
  const ticking = useNow(30_000);
  const part = stepPartOf(run, step.name, now ?? new Date(ticking), undefined, useUnchecked());
  if (sending.taken) return <GateTaken step={step.name} taken={sending.taken} />;

  const shows = SECTIONS[place];
  return (
    <Body size="medium" component="div" className="contents">
      <section aria-label={`The gate of ${step.name}`} data-gate="awaiting" data-gate-place={place} className="@container/gate min-w-0">
        <GateTop run={run} step={step} place={place} head={part.head} onClose={onClose} />
        {owed.files && (
          <GateOwed run={run.id} step={step.name} files={owed.files} answers={owed.answers} onAnswers={hears && owed.setAnswers} />
        )}
        {shows.has('files') && <GateFiles run={run.id} step={step} />}
        <Asked run={run.id} step={step} so={so} hears={hears} />
        <Decide questions={so.questions} asksFiles={owed.files !== null} answers={hears !== null} context={context} />
        {shows.has('hands-on') && part.gave !== 'none' && (
          <GateHandsOn run={run} step={step} gave={part.gave} next={nextOf(run, step.name)} />
        )}
        <Budgets step={step.name} so={so} hears={hears} />
        {shows.has('answer') && <GateAnswer step={step} />}
        <GateWaits waits={so.waits} />
        {hears && <GateSays step={step.name} so={so} owed={owed} sending={sending} />}
      </section>
    </Body>
  );
}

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
            <Waits waits={waits} state="settled" />
          </AskedAfter>
        )}
        {budgets?.from === 'approved' && <GateBudgetRows step={step} budgets={budgets} />}
        {changes && changes.length > 0 && <GateChangeRows step={step} changes={changes} />}
      </section>
    </Body>
  );
}
