/** The files a gate was answered about, at the try the step shows, each with the answer it got, in the frame they were answered in. */
import type { StepView } from '@/lib/runView';
import type { AnsweredFile } from 'ui/facts/gateOwed';
import { Files } from 'ui/parts';
import { useViewContext } from '@/lib/useViewContext';
import type { ViewRun } from '@/lib/viewContext';
import { GateSection } from './GateSection';

/** How many files were accepted and declined, in words, a side with none left out. */
const countsOf = (files: readonly AnsweredFile[]) =>
  (['accept', 'decline'] as const)
    .map((answer) => ({ answer, count: files.filter((file) => file.said.answer === answer).length }))
    .filter(({ count }) => count > 0)
    .map(({ answer, count }) => `${count} ${answer === 'accept' ? 'accepted' : 'declined'}`)
    .join(' · ');

/**
 * The section of the files a gate was answered about, at the try the step shows.
 * @param props.run The run's facts.
 * @param props.step The gated step, as the run's view has it.
 */
export function GateAnswered({ run, step }: { run: ViewRun; step: StepView }) {
  const context = useViewContext(run, step, null);
  return (
    <div className="min-w-0">
      <GateSection name="answered" title="Changed files" note={countsOf(context.data.answered)}>
        <Files context={context} which="asked" />
      </GateSection>
    </div>
  );
}
