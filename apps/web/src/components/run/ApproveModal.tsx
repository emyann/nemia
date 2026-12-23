import { useState, type CSSProperties, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { XIcon } from 'lucide-react';
import { Dialog, IconButton, Modal, Title } from '@/components/ui/ds';
import { CutFrame, CutPress, type FrameHue } from '@/components/look';
import { agentsQuery } from '@/lib/api/agents';
import { CUT_MODAL, GROWS_FROM_PRESS } from '@/lib/classes';
import { gateOfStep } from '@/lib/gate';
import { useStepView } from '@/lib/runView';
import { WAIT_ACTIONS } from '@/lib/words';
import type { WaitAction as Action } from '../../../contracts/wait-action.contract.ts';
import { Answered } from '../gate/Ask';
import { Gate } from '../gate/Gate';
import { StepPart } from '../step/part/StepPart';
import { Unread } from '../step/StepBar';

/**
 * The modal's one frame, the look's cut frame in `hue`, as wide as what it holds: the part's width at M at least, Tailwind's `3xl`
 * (48rem) at most, and never past the window: the title `said` and its close on one row at its top,
 * then `children`, which scroll inside the frame under that row when they are taller than the window, the frame's one-pixel edge
 * kept inside the kit's 16 pixels from each edge of the window.
 */
function Framed({ hue, said, onClose, children }: { hue: FrameHue; said: string; onClose: () => void; children: ReactNode }) {
  return (
    <CutFrame hue={hue} size={24} className="w-fit max-w-[min(48rem,calc(100vw-2rem))] min-w-[min(416px,calc(100vw-2rem))]">
      <div data-approve-modal className="flex max-h-[calc(100dvh-2rem-2px)] flex-col">
        <div className="flex shrink-0 items-center justify-between gap-4 pt-3 pr-4 pl-4">
          <Title size="medium" component="h2" className="m-0">
            {said}
          </Title>
          <IconButton variant="standard" size="xsmall" icon={XIcon} aria-label="Close" onPress={onClose} className="shrink-0" />
        </div>
        <div className="min-h-0 overflow-y-auto">{children}</div>
      </div>
    </CutFrame>
  );
}

/** The sheet of a gate: one cut frame that waits on you, which scrolls inside when the gate is taller than the window. */
function Sheet({ children }: { children: ReactNode }) {
  return (
    <CutFrame hue="yours" size={24} className="w-[min(46rem,calc(100vw-2rem))]">
      <div data-approve-modal className="@container/sheet max-h-[calc(100dvh-2rem-2px)] overflow-y-auto">
        <div className="p-4 @lg/sheet:p-6">{children}</div>
      </div>
    </CutFrame>
  );
}

/**
 * The step `step` of the run `run` read once the modal opens (it and the steps that hand it what it got, no other), and the agents: where
 * the step waits at its gate, the gate (`Gate`), its close in its own head; else the step's part at M, or
 * the step's questions and its answer, as the run's page offers them, its body drawn in the modal's one frame, in the step's hue, under
 * the title `said` and its close.
 */
function Opened({ run, step, said, onClose }: { run: string; step: string; said: string; onClose: () => void }) {
  const { view, error } = useStepView(run, step);
  const agents = useQuery(agentsQuery);
  if (!view)
    return (
      <Framed hue="none" said={said} onClose={onClose}>
        <Unread id={run} error={error} />
      </Framed>
    );
  const own = view.steps.find((s) => s.name === step);
  if (own && gateOfStep(view, own))
    return (
      <Sheet>
        <Gate run={view} step={own} place="sheet" onClose={onClose} />
      </Sheet>
    );
  return (
    <StepPart
      view={view}
      step={step}
      size="M"
      agents={agents.data}
      frame={(body, hue) => (
        <Framed hue={hue} said={said} onClose={onClose}>
          {body}
        </Framed>
      )}
    />
  );
}

/** The data mark a card's button carries, by what it does: `data-approve`, `data-answer`, `data-recheck`, `data-retry`, `data-fix`. */
function markOf({ verb, step }: Action) {
  if (verb === 'approve') return { 'data-approve': step };
  if (verb === 'answer') return { 'data-answer': step };
  if (verb === 'recheck') return { 'data-recheck': step };
  if (verb === 'retry') return { 'data-retry': step };
  return { 'data-fix': step };
}

/** Where the modal grows from: the middle of what was pressed, from the middle of the window, where the kit centres its panel. */
const pressOf = (pressed: Element) => {
  const at = pressed.getBoundingClientRect();
  return {
    '--press-x': `${at.left + at.width / 2 - window.innerWidth / 2}px`,
    '--press-y': `${at.top + at.height / 2 - window.innerHeight / 2}px`,
  } as CSSProperties;
};

/**
 * A waiting card's button, `action`: its verb alone on its face, Approve or Answer, whatever the step's name, and the verb with the step
 * as its name and its hover (`WAIT_ACTIONS`); and the modal it opens, named so too. At an approval's gate, the whole gate; at a step that
 * waits on an answer, its part at M: what it needs, its questions and the answer that asks its next try. What it holds draws the modal's
 * one cut frame: the kit's dialog draws no surface of its own around it, and keeps the scrim, the focus trap and Escape. The modal
 * grows out of the press that opened it and shrinks back into it, and closes once the api has taken the answer (`Answered`).
 * @param props.run The run's id.
 * @param props.action What the button does, and the name of the step that waits.
 */
export function WaitAction({ run, action }: { run: { id: string }; action: Action }) {
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState<CSSProperties>({});
  const close = () => setOpen(false);
  const { face, named } = WAIT_ACTIONS[action.verb];
  const said = named(action.step);
  const marked = markOf(action);
  return (
    <>
      <span title={said} className="inline-flex">
        <CutPress
          {...marked}
          aria-label={said}
          onPress={(event) => {
            setFrom(pressOf(event.target));
            setOpen(true);
          }}
        >
          {face}
        </CutPress>
      </span>
      <Modal isOpen={open} onOpenChange={setOpen} style={from} isAnimated={false} className={GROWS_FROM_PRESS}>
        <Dialog title={said} className={CUT_MODAL}>
          <Answered.Provider value={close}>
            <Opened run={run.id} step={action.step} said={said} onClose={close} />
          </Answered.Provider>
        </Dialog>
      </Modal>
    </>
  );
}
