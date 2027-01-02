/**
 * A step waiting at its gate, as the one component every place draws it with: a frame around one view. The frame is Nemia's: who asks and
 * what it cost, the way to all the step hands on, the person's earlier answer, what the steps after it wait for, then their word and the
 * one press, with Send back beside it. The view is what the gate shows (`GateContent`), its author's or Nemia's own. The place says only
 * how much of either it draws (`SECTIONS`), so no page composes a gate of its own.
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
import { type RunDetail, type StepView } from '../../lib/runView';
import { titleOf } from '../../lib/factory';
import { type PartHead, stepPartOf } from '../../lib/stepPart';
import { useNow } from 'ui/parts';
import { useUnchecked } from '../../lib/useUnchecked';
import { when } from '../step/StepFacts';
import { useViewContext } from '../../lib/useViewContext';
import { readContextOf, type ViewContext } from 'ui/facts/viewContext';
import type { ViewBudgets, ViewChanges, ViewPart } from 'ui/facts/viewParts';
import { ASKED_PARTS } from '../../lib/gateView';
import { VIEW_LENDS } from '../closeout/viewLends';
import type { AskView } from 'ui/facts/askStands';
import { useGiven } from '@/components/look';
import { GateAnswer } from './GateAnswer';
import { GateSays, GateTaken, GateWaits } from './GateAside';
import { GateContent } from './GateContent';
import { GateHead } from './GateHead';
import { type AnswersSoFar, asksOf, type FileAnswers, GateHeld, useHeldGate } from './GateHeld';
import { GateReads } from './GateReads';
import { GateRole } from './GateRole';
import { Body, Label } from 'ui/ds';
import { Actor, Asks, Budgets, Changes, Decision } from 'ui/parts';

/** A gated step's gate, as its object's status holds it. */
type StepGate = NonNullable<StepView['gate']>;
/** A person's approval of the try a gated step is on. */
type StepApproval = NonNullable<StepGate['approval']>;

/** Where a gate is drawn: the Approve sheet, the run's page, Nemia's chat, or the step's own part. */
export type GatePlace = 'sheet' | 'page' | 'chat' | 'part';

/** What of the frame a place may leave out, since it says it already. */
type Told = 'head' | 'title' | 'reads' | 'answer';

/** What each place draws: how much of the frame, and the parts of the view, all of them where null. */
const SECTIONS: Record<GatePlace, { readonly frame: ReadonlySet<Told>; readonly parts: readonly ViewPart[] | null }> = {
  sheet: { frame: new Set(['head', 'title', 'reads', 'answer']), parts: null },
  page: { frame: new Set(['head', 'reads', 'answer']), parts: null },
  chat: { frame: new Set(['head', 'title', 'reads', 'answer']), parts: null },
  part: { frame: new Set(), parts: ASKED_PARTS },
};

type GateProps = {
  run: RunDetail;
  step: StepView;
  place: GatePlace;
  /** The instant its waiting is said at, else the clock, read again every 30 seconds. */
  now?: Date;
};

/**
 * The gate of `step` in `run`, as `place` draws it, a new one for each try.
 * @param props.run The run's view.
 * @param props.step Its gated step.
 * @param props.place The place that draws the gate.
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

/** What stands above what the gate asks: its head, or, where its place draws one of its own, the role the gate names alone. */
function GateTop({ run, step, place, head }: Omit<GateProps, 'now'> & { head: PartHead }) {
  const shows = SECTIONS[place].frame;
  if (shows.has('head'))
    return <GateHead run={run} step={step} head={head} title={shows.has('title') ? titleOf(run) : null} titled={place === 'sheet'} />;
  return step.gate?.role ? <GateRole run={run} role={step.gate.role} className="pb-5" /> : null;
}

/** Whether the person has answered what only the gate holds: a file, whose answer frames the next one, a change or a cap. */
const hasAnswered = (so: AnswersSoFar, { answers: { drafts, writing } }: FileAnswers) =>
  drafts.length + writing.length + so.changed.declined.length + so.changed.accepted.length + Object.keys(so.amounts).length > 0;

/** The gate held around this (`GateHeld`), in one column: what `place` draws of it, or what the api has taken of it. */
function GateOfTry({ place, now }: Omit<GateProps, 'run' | 'step'>) {
  const { run, step, so, owed, sending } = useHeldGate();
  useGiven(hasAnswered(so, owed));
  const context = useViewContext(run, step, null);
  const ticking = useNow(30_000);
  const part = stepPartOf(run, step.name, now ?? new Date(ticking), undefined, useUnchecked());
  if (sending.taken) return <GateTaken step={step.name} taken={sending.taken} />;

  const { frame, parts } = SECTIONS[place];
  return (
    <Body size="medium" component="div" className="contents">
      <section aria-label={`The gate of ${step.name}`} data-gate="awaiting" data-gate-place={place} className="@container/gate min-w-0">
        <GateTop run={run} step={step} place={place} head={part.head} />
        <GateContent parts={parts} gave={part.gave} />
        {frame.has('reads') && part.gave !== 'none' && <GateReads run={run} step={step} gave={part.gave} next={nextOf(run, step.name)} />}
        {frame.has('answer') && <GateAnswer step={step} />}
        <GateWaits context={context} />
        {context.may.answer && <GateSays step={step.name} so={so} owed={owed} sending={sending} />}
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
 * A gated step's approval, under the step: the try approved, when, by whom and whose decision, and the words given with it, as the
 * person wrote them — what every step after the gate is handed under `## Approved` — then what the step asks around its gate as it stands
 * now, a thing still to do ticked here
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
  budgets?: ViewBudgets | null;
  changes?: ViewChanges | null;
}) {
  const things = asksOf(asks, 'do');
  const waits = asksOf(asks, 'wait');
  const read = readContextOf({
    state: 'settled',
    data: { run, step, try: approval.try, output: {}, given: approval, asks, budgets, changes },
  });
  const context = { ...read, may: { answer: false, tick: true }, lends: VIEW_LENDS } satisfies ViewContext;
  return (
    <Body size="medium" component="div" className="contents">
      <section aria-label={`The approval of ${step}`} data-approval={approval.try} className="min-w-0 space-y-3 text-on-surface-variant">
        <div className="space-y-1">
          <p>
            <span className="font-medium text-on-surface">Approved</span>{' '}
            <span className="text-on-surface-variant">
              try {approval.try}, {when(approval.at)} · {approval.message === null ? 'handed the approval' : 'handed your words'}
            </span>
          </p>
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <Actor actor={approval.actor} />
            <Decision decided={approval.decided} />
          </div>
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
            <Asks context={context} kind="do" />
          </AskedAfter>
        )}
        {waits.length > 0 && (
          <AskedAfter title="It waits for">
            <Asks context={context} kind="wait" />
          </AskedAfter>
        )}
        {budgets?.from === 'approved' && <Budgets context={context} />}
        {changes && changes.length > 0 && <Changes context={context} />}
      </section>
    </Body>
  );
}
