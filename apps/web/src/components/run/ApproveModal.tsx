import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CutDialog, CutPress, Unread } from '@/components/look';
import { agentsQuery } from '@/lib/api/agents';
import { gateOfStep } from '@/lib/gate';
import { useStepView } from '@/lib/runView';
import { WAIT_ACTIONS } from '@/lib/words';
import type { WaitAction as Action } from '../../../contracts/wait-action.contract.ts';
import { Answered } from '../gate/Ask';
import { Gate } from '../gate/Gate';
import { StepPart } from '../step/part/StepPart';

/** The least a dialog holds while its gate is read, so the panel that grows is near the size it ends at. */
const GATE_HIGH = 'min-h-[min(17rem,calc(100dvh-10rem))]';

/**
 * The step `step` of the run `run` read once the dialog opens (it and the steps that hand it what it got, no other), and the agents: where
 * the step waits at its gate, the gate (`Gate`); else the step's part at M, or the step's questions and its answer, as the run's page
 * offers them. What sends the answer stands in the dialog's deck. `approves` says a gate is what will be drawn, before it is read.
 */
function Opened({ run, step, approves }: { run: string; step: string; approves: boolean }) {
  const { view, error } = useStepView(run, step);
  const agents = useQuery(agentsQuery);
  if (!view)
    return (
      <div className={approves ? GATE_HIGH : undefined}>
        <Unread id={run} error={error} />
      </div>
    );
  const own = view.steps.find((s) => s.name === step);
  if (own && gateOfStep(view, own)) return <Gate run={view} step={own} place="sheet" />;
  return <StepPart view={view} step={step} size="M" agents={agents.data} frame={(body) => body} />;
}

/** The data mark a card's button carries, by what it does: `data-approve`, `data-answer`, `data-fix`. */
function markOf({ verb, step }: Action) {
  if (verb === 'approve') return { 'data-approve': step };
  if (verb === 'answer') return { 'data-answer': step };
  return { 'data-fix': step };
}

/**
 * A waiting card's button, `action`: its verb alone on its face, Approve, Answer or Fix it, whatever the step's name, and the verb with
 * the step as its name and its hover (`WAIT_ACTIONS`); and the dialog it opens, titled so too. At an approval's gate, the whole gate; at a
 * step that waits on an answer, its part at M: what it needs, its questions and the answer that asks its next try; at one a check
 * stopped, its fixes. It closes once the api has taken the answer (`Answered`).
 * @param props.run The run's id.
 * @param props.action What the button does, and the name of the step that waits.
 * @param props.quiet Whether it is drawn small, with no ground, as on a run's folded row.
 */
export function WaitAction({ run, action, quiet = false }: { run: { id: string }; action: Action; quiet?: boolean }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const { face, named } = WAIT_ACTIONS[action.verb];
  const said = named(action.step);
  const marked = markOf(action);
  return (
    <>
      <span title={said} className="inline-flex">
        <CutPress {...marked} quiet={quiet} aria-label={said} onPress={() => setOpen(true)}>
          {face}
        </CutPress>
      </span>
      <CutDialog kind="yours" title={said} width={action.verb === 'approve' ? 736 : 640} fromYours isOpen={open} onClose={close}>
        <Answered.Provider value={close}>
          <Opened run={run.id} step={action.step} approves={action.verb === 'approve'} />
        </Answered.Provider>
      </CutDialog>
    </>
  );
}
