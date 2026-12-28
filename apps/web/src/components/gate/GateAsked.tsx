/**
 * What a gate asks a person beside its questions: the files it asks a yes for, what there is to do and the changes behind it, and the
 * budgets it proposes, each the package's part under the gate's own heading, with its answer, or read only for a viewer who may not give
 * one; and all of it as the step's page draws it, in its main view (`GateAsked`), while the one press stands beside it (`GateAside`).
 */
import { widens } from 'ui/facts/changeAnswers';
import { thingsNote, type AskView } from 'ui/facts/askStands';
import type { ViewContext } from 'ui/facts/viewContext';
import type { ViewChanges } from 'ui/facts/viewParts';
import { Asks, Budgets, Changes } from 'ui/parts';
import { useViewContext } from '../../lib/useViewContext';
import { asksOf, useHeldGate } from './GateHeld';
import { GateOwed } from './GateFiles';
import { GateSection } from './GateSection';

/** Whether every change is a new card, which the section's words then call cards. */
const allFiled = (changes: ViewChanges) => changes.every((c) => c.kind === 'Card' && c.action === 'create');

/** What the section says of the changes: how many there are, and when they happen. */
const changesNote = (changes: ViewChanges) => {
  const [thing, done] = allFiled(changes) ? ['card', 'filed'] : ['change', 'made'];
  const many = `${changes.length} ${thing}${changes.length === 1 ? '' : 's'} · ${done} when you approve, unless unticked`;
  return changes.some(widens) ? `${many}. Answer what widens access.` : many;
};

/** What the section says beside its heading: its things to do, then its changes, each where there is one. */
const noteOf = (things: readonly AskView[], changes: ViewChanges) =>
  [thingsNote(things), changes.length > 0 ? changesNote(changes) : null].filter((said) => said !== null).join(' · ');

/**
 * What the gate asks to be done and changed, under one heading: each with its answer, or read only with no control.
 * @param props.context The context of the gated step's closeout.
 */
export function GateToDo({ context }: { context: ViewContext }) {
  const things = asksOf(context.data.asks ?? undefined, 'do');
  const changes = context.data.changes ?? [];
  const asked = things.length > 0 && <Asks context={context} kind="do" />;
  if (context.does.changes === null)
    return (
      <>
        {asked && (
          <GateSection name="to-do" title="To do" note={thingsNote(things) ?? undefined}>
            {asked}
          </GateSection>
        )}
        {changes.length > 0 && (
          <div className="pb-5">
            <Changes context={context} />
          </div>
        )}
      </>
    );
  if (changes.length + things.length === 0) return null;
  return (
    <GateSection name="to-do" title="For you to do" yours note={noteOf(things, changes)}>
      <div className="space-y-4">
        {asked}
        {changes.length > 0 && <Changes context={context} />}
      </div>
    </GateSection>
  );
}

/**
 * The budgets the step proposes, in fields under the gate's heading, or read only with no control; nothing where it proposes none.
 * @param props.context The context of the gated step's closeout.
 */
export function GateBudgets({ context }: { context: ViewContext }) {
  if (context.data.budgets?.from !== 'proposed') return null;
  if (context.does.amounts === null) return <Budgets context={context} />;
  return (
    <GateSection name="budgets" title="Budgets" note="It proposes; change one before you approve">
      <Budgets context={context} />
    </GateSection>
  );
}

/** What the gate held around this (`GateHeld`) asks beside its questions, at its place's whole width. */
export function GateAsked() {
  const { run, step } = useHeldGate();
  const context = useViewContext(run, step, null);
  return (
    <div data-gate-asked className="min-w-0">
      <GateOwed context={context} />
      <GateToDo context={context} />
      <GateBudgets context={context} />
    </div>
  );
}
