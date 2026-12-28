import { useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { CutPress } from '@/components/look';
import { PAGE_VIEWS } from '@/lib/chipAddress';
import { stepFieldLink } from '@/lib/factoryAddress';
import { useChosenTries, type RunDetail, type StepView } from '@/lib/runView';
import { setTry } from '@/lib/tryAddress';
import { GateHeld } from '../gate/GateHeld';
import { AsksBand } from './whole/AsksBand';
import type { ChipPress } from './whole/ToChip';
import { useWhole } from './whole/useWhole';
import { WholeAside } from './whole/WholeAside';
import { WholeMain } from './whole/WholeMain';
import { WholePlate } from './whole/WholePlate';
import { WholeTitle } from './whole/WholeTitle';

/**
 * What the step bar holds of one step: the regions of the step's page in one column, a pressed chip's view right under the plate, its
 * figures and its gate after the view. The view shown is this panel's own and never the address's, whose `?chip=` is the page's under it:
 * mounted by its run and step, it opens on that step's first. A text or a list cut for want of room opens the step's page on its chip. It
 * reaches 6 px into its place on either side, the room the files frame's ticks and its strip's focus ring stand in.
 * @param props.run The run the step is of.
 * @param props.step The step, read.
 * @param props.now The instant its times are said at, else the clock, read again every 30 seconds.
 */
export function StepInspector({ run, step, now: given }: { run: RunDetail; step: StepView; now?: Date }) {
  const navigate = useNavigate();
  const tries = useChosenTries();
  const [asking, ask] = useState<string | null>(null);
  const { now, part, asked, title, ins, outs, views, plate, shown, chipOf } = useWhole(run, step, asking, given);
  const way: ChipPress = {
    show: (chip, current = false) => {
      ask(chip ?? null);
      if (current)
        void navigate({
          to: '.',
          search: (prev: { try?: string }) => setTry(prev, step.name, null),
          replace: true,
          resetScroll: false,
        });
    },
  };
  return (
    <GateHeld run={run} step={step}>
      <section
        data-step-panel={step.name}
        data-step-whole
        aria-label={step.name}
        className="-mx-1.5 flex min-w-0 flex-col gap-6 px-1.5 text-on-surface"
      >
        <div className="flex min-w-0 flex-col items-start gap-3 empty:hidden">
          <WholeTitle step={step} title={title} said={views.report} way={way} level="h3" />
          {views.told && (
            <CutPress quiet onPress={() => way.show(PAGE_VIEWS.told)}>
              Instructions
            </CutPress>
          )}
        </div>
        <AsksBand run={run} step={step} part={part} asked={asked} />
        <WholePlate ins={plate} outs={outs} shown={shown} onShow={ask} />
        <WholeMain
          now={now}
          run={run}
          step={step}
          part={part}
          title={title}
          ins={ins}
          outs={outs}
          shown={shown}
          opens={(of, at) => void navigate(stepFieldLink(run.factory, run.id, of, tries, at))}
        />
        <WholeAside run={run} step={step} part={part} asked={asked} chipOf={chipOf} way={way} now={now} />
      </section>
    </GateHeld>
  );
}
