/**
 * The files the run's gates show and nobody accepted, on the run's page, in flight and once they landed. The page gives no answer here:
 * while a no is still taken it says how one is given, and a no that came too late is said with its words. A gate that waits for an answer
 * shows its own, and is left out.
 */
import { Unasked } from 'ui/parts';
import { Body } from 'ui/ds';
import type { RunDetail, StepView } from '@/lib/runView';
import { lateNoesOf, takesNoOf, unaskedSteps } from '@/lib/unaccepted';
import { useViewer } from '@/lib/useViewer';

/** What nobody answered so far: the page gives no answer. */
const NONE = { drafts: [], writing: [] };

/** The files the gate of `step` shows, and the noes it refused. */
function OfStep({ run, step }: { run: RunDetail; step: StepView }) {
  const opens = useViewer({ run: run.id, of: 'gate', step: step.name });
  const files = step.gate?.files;
  return (
    <div data-not-accepted={step.name} className="min-w-0 space-y-3">
      <Unasked files={files?.unasked ?? []} more={files?.unaskedMore ?? 0} answers={NONE} onAnswers={null} opens={opens}>
        {takesNoOf(run, step) && (
          <>
            To decline one:{' '}
            <code className="font-mono break-all">{`nemia approve ${run.id} ${step.name} --decline-file "<path>=<why>"`}</code>
          </>
        )}
      </Unasked>
      {lateNoesOf(step).map(({ path, words }) => (
        <Body key={path} size="small" component="p" data-late-no={path} className="min-w-0 break-words">
          Declined too late: <span className="font-mono">{path}</span>
          {words && `, ${words}`}
        </Body>
      ))}
    </div>
  );
}

/**
 * The files of each gate of the run that shows some. Nothing where none does.
 * @param props.run The run.
 */
export function NotAccepted({ run }: { run: RunDetail }) {
  return unaskedSteps(run).map((step) => <OfStep key={step.name} run={run} step={step} />);
}
