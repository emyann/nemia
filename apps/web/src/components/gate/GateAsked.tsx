/**
 * What a gate asks a person beside its questions: the files it asks a yes for, what there is to do and the changes behind it, and the
 * budgets it proposes, each with its answer, or read only for a viewer who may not give one; and all of it as the step's page draws it, in
 * its main view (`GateAsked`), while the one press stands beside it (`GateAside`).
 */
import { asksOf, useHeldGate, type AnswersSoFar, type Hears } from './GateHeld';
import { thingsNote } from '../../lib/askStands';
import type { StepView } from '../../lib/runView';
import { DoRow } from './AskRows';
import { GateBudgetRows, GateBudgetTable } from './GateBudgets';
import { GateChangeRows } from './GateChanges';
import { GateOwed } from './GateOwed';
import { GateSection } from './GateSection';
import { GateToDo } from './GateToDo';

/** What the gate asks to be done and changed: each with its answer, or read only with no control. */
export function Asked({ run, step, so, hears }: { run: string; step: StepView; so: AnswersSoFar; hears: Hears }) {
  const { changes, unchecked, accepted } = so;
  const things = asksOf(step.stepAsks, 'do');
  if (hears === null)
    return (
      <>
        {things.length > 0 && (
          <GateSection name="to-do" title="To do" note={thingsNote(things) ?? undefined}>
            <ul className="space-y-4">
              {things.map((ask) => (
                <li key={ask.name} className="min-w-0">
                  <DoRow ask={ask} />
                </li>
              ))}
            </ul>
          </GateSection>
        )}
        {changes.length > 0 && (
          <div className="pb-5">
            <GateChangeRows step={step.name} changes={changes} proposed />
          </div>
        )}
      </>
    );
  if (changes.length + things.length === 0) return null;
  return (
    <GateToDo
      things={things}
      at={{ run, step: step.name, try: step.current?.try ?? 1 }}
      changes={changes}
      unchecked={unchecked}
      accepted={accepted}
      onAnswer={hears.onChanges}
    />
  );
}

/** The budgets the step proposes, in fields, or read only with no control; nothing where it proposes none. */
export function Budgets({ step, so, hears }: { step: string; so: AnswersSoFar; hears: Hears }) {
  if (so.budgets === null) return null;
  if (hears === null) return <GateBudgetRows step={step} budgets={so.budgets} />;
  return <GateBudgetTable budgets={so.budgets} amounts={so.amounts} onAmounts={hears.onAmounts} />;
}

/** What the gate held around this (`GateHeld`) asks beside its questions, at its place's whole width. */
export function GateAsked() {
  const { run, step, so, owed, hears } = useHeldGate();
  return (
    <div data-gate-asked className="@container/gate min-w-0">
      {owed.files && (
        <GateOwed run={run.id} step={step.name} files={owed.files} answers={owed.answers} onAnswers={hears && owed.setAnswers} />
      )}
      <Asked run={run.id} step={step} so={so} hears={hears} />
      <Budgets step={step.name} so={so} hears={hears} />
    </div>
  );
}
