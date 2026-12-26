/**
 * What a gate ends with: what the steps after it wait for, then the person's word and the one press with Send back beside it, and what it
 * says once the api has taken either; and the gate as the step's page draws it beside its main view (`GateAside`): who answers it, a row
 * for each thing it asks, leading to where that is answered, then the word and the press, which sends them all.
 */
import type { ViewState } from '../../lib/viewStand';
import type { AskView } from '../../lib/askStands';
import type { Frozen } from '../../lib/frozen';
import { partTitle } from '../../lib/closeoutDigest.ts';
import { pressOf, standingOf } from '../../lib/gatePress.ts';
import { unanswered } from '../../lib/question-draft/questionDraft.ts';
import { WaitRow } from './AskRows';
import { budgetsGiven } from './GateBudgets';
import { acceptedOf, declinedOf, keyOf, unansweredOf, widens, type GateChanges, type Unchecked } from './GateChanges';
import { approvalBody, backOf, gateCounts, useHeldGate, type AnswersSoFar, type FileAnswers, type Sending } from './GateHeld';
import { GateRole } from './GateRole';
import { GateSection } from './GateSection';
import { GateWord } from './GateWord';
import { Body } from '@/components/ui/ds';
import { RollingCount } from '@/components/look';
import { ToChip, type ChipWay } from '../step/whole/ToChip';

/**
 * Why Approve waits, a line each: the files left or not read, the questions not answered, the caps with no amount, and the changes that
 * widen access unanswered.
 */
const approveWaits = (files: FileAnswers, left: readonly string[], unread: readonly string[], open: readonly string[]) => [
  ...(files.left > 0 ? [`Files left: ${files.left}`] : []),
  ...(files.files && files.files.message !== null ? ['Files not read yet'] : []),
  ...(left.length > 0 ? [`Not answered: ${left.join(' · ')}`] : []),
  ...(unread.length > 0 ? [`No amount above $0 for: ${unread.join(' · ')}`] : []),
  ...(open.length > 0 ? [`Say yes or no to what widens access: ${open.join(' · ')}`] : []),
];

/** The changes as the press reads them: what each does, and how it stands as the person has answered so far. */
const pressChanges = (changes: Frozen<GateChanges>, unchecked: Unchecked, accepted: Unchecked) =>
  changes.map((c) => ({
    kind: c.kind,
    action: c.action,
    standing: standingOf(widens(c), unchecked.has(keyOf(c)), accepted.has(keyOf(c))),
  }));

/** The waits of a step, a line each, by how the closeout that asks them stands. */
export function Waits({ waits, state }: { waits: readonly AskView[]; state: ViewState }) {
  return (
    <ul className="space-y-3">
      {waits.map((ask) => (
        <li key={ask.name}>
          <WaitRow ask={ask} state={state} />
        </li>
      ))}
    </ul>
  );
}

/** The section of what the steps after the gate wait for: none where they wait for nothing. */
export function GateWaits({ waits }: { waits: readonly AskView[] }) {
  if (waits.length === 0) return null;
  return (
    <GateSection name="waits" title="What it waits for" quiet>
      <Waits waits={waits} state="open" />
    </GateSection>
  );
}

/** The person's word and the one press: what it says, what it waits on and what it sends of all they answered. */
export function GateSays({ step, so, owed, sending }: { step: string; so: AnswersSoFar; owed: FileAnswers; sending: Sending }) {
  const { questions, draft, changes, unchecked, accepted } = so;
  const { given, unread } = budgetsGiven(so.budgets, so.amounts);
  const open = new Set(unansweredOf(changes, unchecked, accepted));
  const titles = (which: ReadonlySet<string>) => changes.filter((c) => which.has(keyOf(c))).map((c) => c.title);
  const declines = owed.press === 'send-back';
  return (
    <GateWord
      step={step}
      press={pressOf(questions.length > 0, pressChanges(changes, unchecked, accepted), so.waits)}
      files={owed.press}
      waits={declines ? [] : approveWaits(owed, unanswered(questions, draft), unread, titles(open))}
      declined={declines ? [] : titles(unchecked)}
      sending={declines ? sending.declining : sending.approval}
      onPress={(words) => {
        if (declines) return sending.declining.mutate({ ...owed.body, ...(words.trim() ? { message: words } : {}) });
        const body = approvalBody(questions, draft, words, given, declinedOf(changes, unchecked), acceptedOf(changes, accepted));
        return sending.approval.mutate({ ...body, ...owed.body });
      }}
      back={backOf(step, so, owed, sending)}
    />
  );
}

/** A gate once a person's word is taken (`takenOf`): the step it was about, and what the next tick does with it. */
export function GateTaken({ step, taken }: { step: string; taken: { named: string; said: string } }) {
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

/** One thing the gate asks: its name, how many, and the way to the current try's view it is answered on. */
function AskedRow({
  name,
  count,
  chip,
  way,
  onFollow,
}: {
  name: string;
  count: number;
  chip: string | undefined;
  way: ChipWay;
  onFollow: (row: Element) => void;
}) {
  return (
    <Body size="medium" component="li" data-gate-row={name} className="border-b border-outline-variant last:border-b-0">
      <ToChip way={way} chip={chip} current onFollow={onFollow} className="flex min-h-10 w-full items-center justify-between gap-3">
        {name}
        <span className="font-mono text-on-surface-variant">
          <RollingCount value={count} />
        </span>
      </ToChip>
    </Body>
  );
}

/**
 * The gate held around this (`GateHeld`), beside the step's main view.
 * @param props.chipOf The view a thing it asks is answered on: a field of the closeout's, or, null, that of what it asks beside its questions.
 * @param props.way The way to the step's views.
 * @param props.onFollow What a press on one of them does besides, once its view is asked for, handed the row pressed.
 */
export function GateAside({
  chipOf,
  way,
  onFollow,
}: {
  chipOf: (field: string | null) => string | undefined;
  way: ChipWay;
  onFollow: (row: Element) => void;
}) {
  const { run, step, so, owed, hears, sending } = useHeldGate();
  if (sending.taken) return <GateTaken step={step.name} taken={sending.taken} />;
  const asked = (step.closeout?.questions ?? []).filter((one) => one.questions.length > 0);
  const counts = gateCounts(step);
  const rows = [
    ...asked.map((one) => ({
      name: asked.length > 1 ? partTitle(one.field) : 'Questions',
      count: one.questions.length,
      chip: chipOf(one.field),
    })),
    ...(counts.files > 0 || counts.unread ? [{ name: 'Files left', count: owed.left, chip: chipOf(null) }] : []),
    ...(counts.toDo > 0 ? [{ name: 'To do', count: counts.toDo, chip: chipOf(null) }] : []),
    ...(counts.changes > 0 ? [{ name: 'Changes', count: counts.changes, chip: chipOf(null) }] : []),
    ...(counts.budgets > 0 ? [{ name: 'Budgets', count: counts.budgets, chip: chipOf(null) }] : []),
  ];
  return (
    <Body size="medium" component="div" className="contents">
      <section aria-label={`The gate of ${step.name}`} data-gate="awaiting" data-gate-place="aside" className="@container/gate min-w-0">
        {step.gate?.role && <GateRole run={run} role={step.gate.role} className="pb-4" />}
        {rows.length > 0 && (
          <ul aria-label="What it asks" className="pb-4">
            {rows.map((row) => (
              <AskedRow key={row.name} {...row} way={way} onFollow={onFollow} />
            ))}
          </ul>
        )}
        <GateWaits waits={so.waits} />
        {hears && <GateSays step={step.name} so={so} owed={owed} sending={sending} />}
      </section>
    </Body>
  );
}
