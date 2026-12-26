/**
 * Where a step stands, in place of a closeout it has not given: its state and the message it is served with, on the line over the view;
 * then what it waits on, its note, a closeout that does not read as it came, the files it left so far, and for a session under way the way
 * to it. Every word is the step's own.
 */
import { FileChips } from '@/components/run/Artifacts';
import { TextLink } from '@/components/look';
import { Body } from '@/components/ui/ds';
import { sessionLink } from '@/lib/factoryAddress';
import { atCurrentTry, shownMessageOf, shownTryOf, useChosenTries, type RunDetail, type StepView } from '@/lib/runView';
import { sessionStandIn } from '@/lib/sessionStand';
import { STEP_FACTS, stepState } from '@/lib/status';
import { stepFilesOf, type StepPartModel } from '@/lib/stepPart';
import { stateWordsOf } from '@/lib/words';
import { Note, Waits } from '../part/PartHead';
import { PartSaid } from '../part/PartSaid';
import { ViewLine } from './ViewLine';

/** Where the try shown stands, its state and its word: the step's own at its current try, and an earlier try's by its own codes. */
const standOf = (step: StepView, head: StepPartModel['head']) => {
  const earlier = atCurrentTry(step) === step ? undefined : shownTryOf(step);
  if (earlier === undefined) return { state: head.state, word: head.word, now: true };
  const state = stepState(earlier, false, false);
  return { state, word: stateWordsOf(state, earlier.on, false).rail, now: false };
};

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
  const message = shownMessageOf(step);
  const { state, word, now } = standOf(step, head);
  const { unnamed } = stepFilesOf(step);
  const talks = now && STEP_FACTS[state].say !== 'ended' && sessionStandIn(run, step) === 'started';
  return (
    <div data-step-state={state} className="flex min-w-0 flex-col gap-4">
      <ViewLine name={word}>{message !== title && message !== word && message}</ViewLine>
      {now && head.waits !== 'none' && <Waits waits={head.waits} />}
      {now && head.note !== 'none' && head.note.text !== message && <Note note={head.note} />}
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
