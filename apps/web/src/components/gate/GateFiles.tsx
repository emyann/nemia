/**
 * The files a gated step handed on, looked at before the person answers: the same frame its panel draws (`Artifacts`).
 */
import type { StepView } from '@/lib/runView';
import { filesShown } from 'ui/facts/filesShown';
import { stepFilesOf } from '@/lib/stepPart';
import { Artifacts } from '../run/Artifacts';
import { GateSection } from './GateSection';

/**
 * The section of the files `step` named: none where its author wrote a view for the gate, which shows what it places, nor where the frame
 * can show none of them.
 * @param props.run The run's id.
 * @param props.step The gated step, as the run's view has it.
 */
export function GateFiles({ run, step }: { run: string; step: StepView }) {
  const { named } = stepFilesOf(step);
  if (step.closeout?.gateView !== undefined || filesShown(named, 'panel').framed.length === 0) return null;
  return (
    <GateSection name="files" title="Files">
      <Artifacts artifacts={named} run={run} step={step.name} />
    </GateSection>
  );
}
