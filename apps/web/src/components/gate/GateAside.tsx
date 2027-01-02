/**
 * What a gate ends with: what the steps after it wait for, then the person's word and the one press with Send back beside it, and what it
 * says once the api has taken either; and the gate as the step's page draws it beside its main view (`GateAside`): who answers it, a row
 * for each thing it asks, leading to where that is answered, then the word and the press, which sends them all.
 */
import type { ViewContext } from 'ui/facts/viewContext';
import type { ViewChanges } from 'ui/facts/viewParts';
import { pressOf, standingOf } from '../../lib/gatePress.ts';
import { unanswered } from 'ui/facts/question-draft/questionDraft';
import { budgetsGiven } from 'ui/facts/budgets';
import { acceptedOf, declinedOf, keyOf, unansweredOf, widens, type ChangeAnswers } from 'ui/facts/changeAnswers';
import { useViewContext } from '../../lib/useViewContext';
import { approvalBody, asksOf, backOf, gateCounts, useHeldGate, type AnswersSoFar, type FileAnswers, type Sending } from './GateHeld';
import { GateRole } from './GateRole';
import { GateSection } from './GateSection';
import { GateWord } from './GateWord';
import { Body } from 'ui/ds';
import { Asks, RollingCount } from 'ui/parts';
import { ToChip, type ChipWay } from '@/components/look';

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
const pressChanges = (changes: ViewChanges, { declined, accepted }: ChangeAnswers) =>
  changes.map((c) => ({
    kind: c.kind,
    action: c.action,
    standing: standingOf(widens(c), declined.includes(keyOf(c)), accepted.includes(keyOf(c))),
  }));

/** The section of what the steps after the gate wait for: none where they wait for nothing. */
export function GateWaits({ context }: { context: ViewContext }) {
  if (asksOf(context.data.asks ?? undefined, 'wait').length === 0) return null;
  return (
    <GateSection name="waits" title="What it waits for" quiet>
      <Asks context={context} kind="wait" />
    </GateSection>
  );
}

/** The person's word and the one press: what it says, what it waits on and what it sends of all they answered. */
export function GateSays({ step, so, owed, sending }: { step: string; so: AnswersSoFar; owed: FileAnswers; sending: Sending }) {
  const { questions, draft, changes, changed } = so;
  const { given, unread } = budgetsGiven(so.budgets, so.amounts);
  const open = unansweredOf(changes, changed.declined, changed.accepted);
  const titles = (which: readonly string[]) => changes.filter((c) => which.includes(keyOf(c))).map((c) => c.title);
  const declines = owed.press === 'send-back';
  return (
    <GateWord
      step={step}
      press={pressOf(questions.length > 0, pressChanges(changes, changed), so.waits)}
      files={owed.press}
      waits={declines ? [] : approveWaits(owed, unanswered(questions, draft), unread, titles(open))}
      declined={declines ? [] : titles(changed.declined)}
      sending={declines ? sending.declining : sending.approval}
      onPress={(words, decided) => {
        if (declines) return sending.declining.mutate({ ...owed.body, ...(words.trim() ? { message: words } : {}), decided });
        const body = approvalBody(
          questions,
          draft,
          words,
          given,
          declinedOf(changes, changed.declined),
          acceptedOf(changes, changed.accepted),
        );
        return sending.approval.mutate({ ...body, ...owed.body, decided });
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
        <strong>{taken.named}</strong> <span data-note>{taken.said}</span>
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
 * @param props.chipOf The view a thing it asks is answered on: a field of the closeout's, or, null, what it asks beside its questions.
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
  const { run, step, so, owed, sending } = useHeldGate();
  const context = useViewContext(run, step, null);
  if (sending.taken) return <GateTaken step={step.name} taken={sending.taken} />;
  const asked = (step.closeout?.questions ?? []).filter((one) => one.questions.length > 0);
  const counts = gateCounts(step);
  const rows = [
    ...asked.map((one) => ({
      key: `field:${one.field}`,
      name: (asked.length > 1 ? context.data.titles[one.field] : undefined) ?? 'Questions',
      count: one.questions.length,
      chip: chipOf(one.field),
    })),
    ...(counts.files > 0 || counts.unread ? [{ key: 'Files left', name: 'Files left', count: owed.left, chip: chipOf(null) }] : []),
    ...(counts.toDo > 0 ? [{ key: 'To do', name: 'To do', count: counts.toDo, chip: chipOf(null) }] : []),
    ...(counts.changes > 0 ? [{ key: 'Changes', name: 'Changes', count: counts.changes, chip: chipOf(null) }] : []),
    ...(counts.budgets > 0 ? [{ key: 'Budgets', name: 'Budgets', count: counts.budgets, chip: chipOf(null) }] : []),
  ];
  return (
    <Body size="medium" component="div" className="contents">
      <section aria-label={`The gate of ${step.name}`} data-gate="awaiting" data-gate-place="aside" className="@container/gate min-w-0">
        {step.gate?.role && <GateRole run={run} role={step.gate.role} className="pb-4" />}
        {rows.length > 0 && (
          <ul aria-label="What it asks" className="pb-4">
            {rows.map(({ key, ...row }) => (
              <AskedRow key={key} {...row} way={way} onFollow={onFollow} />
            ))}
          </ul>
        )}
        <GateWaits context={context} />
        {context.may.answer && <GateSays step={step.name} so={so} owed={owed} sending={sending} />}
      </section>
    </Body>
  );
}
