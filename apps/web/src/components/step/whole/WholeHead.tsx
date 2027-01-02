/**
 * The head of a step's page: its name, its state and the way to its instructions in one row, over its title (`WholeTitle`). The name is the
 * page's `h1` where the step has no title, and a plain line over the title where it has one.
 */
import { CutButton, type ChipLinks } from '@/components/look';
import { Body, Title } from 'ui/ds';
import { PAGE_VIEWS } from '@/lib/chipAddress';
import type { StepView } from '@/lib/runView';
import type { PartHead } from '@/lib/stepPart';
import { StateTag } from '../part/PartHead';
import { WholeTitle } from './WholeTitle';

/**
 * The head.
 * @param props.step The step.
 * @param props.head Its part's head, for its state.
 * @param props.title Its title in its own words, null for none.
 * @param props.told Whether there is something it was told.
 * @param props.said Whether it said something, which its full report draws.
 * @param props.fields Whether who asked for its fields is known.
 * @param props.way The way to its views, by the page's address.
 */
export function WholeHead({
  step,
  head,
  title,
  told,
  said,
  fields,
  way,
}: {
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
        {title === null ? (
          <Title size="large" component="h1" className="min-w-0 break-words">
            {step.name}
          </Title>
        ) : (
          <Body size="medium" component="p" data-step-label className="min-w-0 break-words text-on-surface-variant">
            {step.name}
          </Body>
        )}
        <StateTag head={head} />
        {told && (
          <CutButton quiet className="ml-auto" {...way.to(PAGE_VIEWS.told)}>
            Instructions
          </CutButton>
        )}
      </div>
      <WholeTitle step={step} title={title} said={said} fields={fields} way={way} level="h1" />
    </header>
  );
}
