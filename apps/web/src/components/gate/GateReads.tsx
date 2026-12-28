/** The way from a gate to the whole of what its step hands on, on the step's page, and the steps it goes to. */
import { Body } from 'ui/ds';
import { CutButton } from '@/components/look';
import { thingChip } from '@/lib/chipAddress';
import { stepLink } from '@/lib/factoryAddress';
import { useChosenTries, type RunDetail, type StepView } from '@/lib/runView';
import type { PartGave } from '@/lib/stepPart';

/**
 * The line of a gate that leads to all `step` hands on.
 * @param props.run The run's id and factory.
 * @param props.step The gated step, as the run's view has it.
 * @param props.gave What it gave, as its part's model has it.
 * @param props.next The steps that wait on the gate, said where the step names none that takes what it makes.
 */
export function GateReads({
  run,
  step,
  gave,
  next,
}: {
  run: Pick<RunDetail, 'id' | 'factory'>;
  step: StepView;
  gave: PartGave;
  next: readonly string[];
}) {
  const tries = useChosenTries();
  const to = gave.consumers.length > 0 ? gave.consumers : next;
  return (
    <div data-gate-reads className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2 pb-5">
      <CutButton quiet {...stepLink(run.factory, run.id, step.name, tries, thingChip(gave.thing))} data-closeout-read>
        {gave.thing === null ? 'Read it all' : `Read the ${gave.thing}`}
      </CutButton>
      {to.length > 0 && (
        <Body size="small" component="span" colorRole="on-surface-variant" data-gate-next className="min-w-0 break-words">
          {`→ ${to.join(' · ')}`}
        </Body>
      )}
    </div>
  );
}
