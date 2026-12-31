/**
 * The head of a step's page: the run it is of, its name and its state, and the way to its instructions, over its title (`WholeTitle`). A
 * step with no title is titled by its name, its state beside it.
 */
import { CutButton, type ChipLinks } from '@/components/look';
import { RunTrail } from '@/components/run/RunPage';
import { Title } from 'ui/ds';
import { PAGE_VIEWS } from '@/lib/chipAddress';
import { titleOf } from '@/lib/factory';
import type { RunDetail, StepView } from '@/lib/runView';
import type { PartHead } from '@/lib/stepPart';
import { StateTag } from '../part/PartHead';
import { WholeTitle } from './WholeTitle';

/**
 * The head.
 * @param props.run The run.
 * @param props.step The step.
 * @param props.head Its part's head, for its state.
 * @param props.title Its title in its own words, null for its name and its state.
 * @param props.told Whether there is something it was told.
 * @param props.said Whether it said something, which its full report draws.
 * @param props.fields Whether who asked for its fields is known.
 * @param props.way The way to its views, by the page's address.
 */
export function WholeHead({
  run,
  step,
  head,
  title,
  told,
  said,
  fields,
  way,
}: {
  run: RunDetail;
  step: StepView;
  head: PartHead;
  title: string | null;
  told: boolean;
  said: boolean;
  fields: boolean;
  way: ChipLinks;
}) {
  return (
    <header aria-label="The step" className="flex min-w-0 flex-col gap-3">
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
        <RunTrail runId={run.id} name={titleOf(run)} step={step.name} />
        {title !== null && <StateTag head={head} />}
        {told && (
          <CutButton quiet className="ml-auto" {...way.to(PAGE_VIEWS.told)}>
            Instructions
          </CutButton>
        )}
      </div>
      {title === null && (
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          <Title size="large" component="h1" className="min-w-0 break-words">
            {step.name}
          </Title>
          <StateTag head={head} />
        </div>
      )}
      <WholeTitle step={step} title={title} said={said} fields={fields} way={way} level="h1" />
    </header>
  );
}
