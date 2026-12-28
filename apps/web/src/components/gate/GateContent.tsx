/**
 * What a gate shows between its head and the person's word: one view, drawn through the catalog as every surface draws it, its author's or
 * Nemia's own, with whatever approving acts on in it (`gateViewOfStep`). A text or a list cut for want of room ends with a way to the
 * step's page, on the chip that holds it. The frame around it says what the steps after wait for, so the view says only what there is to
 * do.
 */
import { useNavigate } from '@tanstack/react-router';
import { Body } from 'ui/ds';
import { ViewNode } from 'ui/parts';
import type { ViewPart } from 'ui/facts/viewParts';
import { stepFieldLink } from '@/lib/factoryAddress';
import { gateViewOfStep } from '@/lib/gateView';
import { useChosenTries } from '@/lib/runView';
import { chipHolding, outChipsOf } from '@/lib/stepChips';
import type { PartGave } from '@/lib/stepPart';
import { useViewContext } from '@/lib/useViewContext';
import { asksOf, gateCounts, useHeldGate } from './GateHeld';
import { GateSection } from './GateSection';

/**
 * The view of the gate held around this (`GateHeld`), or the parts of it a place draws; nothing where it has none of them.
 * @param props.parts The parts drawn alone; null for the whole view.
 * @param props.gave What the step gave, as its part's model has it, whose whole a cut text leads to; 'none' where nothing is cut.
 */
export function GateViewDrawn({ parts, gave }: { parts: readonly ViewPart[] | null; gave: PartGave | 'none' }) {
  const { run, step } = useHeldGate();
  const navigate = useNavigate();
  const tries = useChosenTries();
  const read = (field: string) => {
    const chips = outChipsOf(step, gave);
    const held = chipHolding(chips, field);
    const chip = chips.find((one) => one.key === held);
    void navigate(stepFieldLink(run.factory, run.id, step.name, tries, { chip, field, thing: gave === 'none' ? null : gave.thing }));
  };
  const context = useViewContext(run, step, gave === 'none' ? null : read);
  const view = gateViewOfStep(step, parts);
  if (view === null) return null;
  const { data } = context;
  return (
    <Body size="medium" component="div" data-gate-view className="@container/view min-w-0">
      <ViewNode view={view} at={view.root} context={{ ...context, data: { ...data, asks: asksOf(data.asks ?? undefined, 'do') } }} />
    </Body>
  );
}

/** Whether the gate held around this asks a person anything beside their yes. */
const useAsksNothing = () => {
  const { step, so } = useHeldGate();
  const { unread, ...counts } = gateCounts(step);
  return so.questions.length === 0 && !unread && Object.values(counts).every((count) => count === 0);
};

/**
 * What the gate held around this shows, parted from the frame by a hairline; a gate that asks nothing says so first, to who may answer it.
 * @param props.parts The parts drawn alone, where the place says the rest; null for the whole view.
 * @param props.gave What the step gave, as its part's model has it.
 * @param props.answers Whether the viewer may answer the gate.
 */
export function GateContent({ parts, gave, answers }: { parts: readonly ViewPart[] | null; gave: PartGave | 'none'; answers: boolean }) {
  const { step } = useHeldGate();
  const nothing = useAsksNothing() && answers;
  return (
    <>
      {nothing && <GateSection name="decide" title="Decide" note="Nothing open: it asks you nothing" />}
      {gateViewOfStep(step, parts) !== null && (
        <div data-gate-content className="border-t border-outline-variant py-5 first:border-t-0 first:pt-0 last:pb-0">
          <GateViewDrawn parts={parts} gave={gave} />
        </div>
      )}
    </>
  );
}
