/**
 * Where a step stands, in place of a closeout it has not given: its state and the message it is served with, on the line over the view;
 * then what it waits on, its note, a closeout that does not read as it came, the files it left so far, and for a session under way the way
 * to it. Every word is the step's own.
 */
import { FileChips } from '@/components/run/Artifacts';
import { TextLink } from '@/components/look';
import { Body } from '@/components/ui/ds';
import { sessionLink } from '@/lib/factoryAddress';
import { useChosenTries, type RunDetail, type StepView } from '@/lib/runView';
import { sessionStandIn } from '@/lib/sessionStand';
import { STEP_FACTS } from '@/lib/status';
import { stepFilesOf, type StepPartModel } from '@/lib/stepPart';
import { Note, Waits } from '../part/PartHead';
import { PartSaid } from '../part/PartSaid';
import { ViewLine } from './ViewLine';

/** The message the try shown is served with: its own, or the step's where it has no try. */
const messageOf = (step: StepView) => step.tries.find((t) => t.try === step.shown)?.message ?? step.message;

/**
 * The state of the step.
 * @param props.run The run.
 * @param props.step The step.
 * @param props.part Its part.
 * @param props.title The page's title, which says the message already for a node that runs no session; null where it is its name.
 */
export function WholeState({ run, step, part, title }: { run: RunDetail; step: StepView; part: StepPartModel; title: string | null }) {
  const tries = useChosenTries();
  const { head, said } = part;
  const message = messageOf(step);
  const { unnamed } = stepFilesOf(step);
  const talks = STEP_FACTS[head.state].say !== 'ended' && sessionStandIn(run, step) === 'started';
  return (
    <div data-step-state={head.state} className="flex min-w-0 flex-col gap-4">
      <ViewLine name={head.word}>{message !== title && message !== head.word && message}</ViewLine>
      {head.waits !== 'none' && <Waits waits={head.waits} />}
      {head.note !== 'none' && head.note.text !== message && <Note note={head.note} />}
      {said !== 'none' && said.kind === 'unreadable' && <PartSaid step={step} said={said} />}
      {unnamed.length > 0 && <FileChips files={unnamed} run={run.id} step={step.name} />}
      {talks && (
        <Body size="medium">
          <TextLink {...sessionLink(run.factory, run.id, step.name, tries)} data-to-session className="underline">
            Open the session
          </TextLink>
        </Body>
      )}
    </div>
  );
}
