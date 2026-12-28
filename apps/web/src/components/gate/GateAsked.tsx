/**
 * What a gate asks beside its questions, as the step's page draws it beside its main view, whose chips hold the questions: the same view
 * the gate shows anywhere, cut to the files it asks a yes for, the things to do, the changes and the budgets.
 */
import { ASKED_BESIDE } from '@/lib/gateView';
import { GateViewDrawn } from './GateContent';

/** What the gate held around this (`GateHeld`) asks beside its questions, at its place's whole width. */
export function GateAsked() {
  return (
    <div data-gate-asked className="min-w-0">
      <GateViewDrawn parts={ASKED_BESIDE} gave="none" />
    </div>
  );
}
