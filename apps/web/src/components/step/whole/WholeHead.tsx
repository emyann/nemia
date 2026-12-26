/**
 * The head of a step's page: the run it is of, its name and its state, the way to its instructions, then its title, which is its closeout's
 * summary or the message it is served with, its rounds or tries, and the way to its full report. A step with neither is titled by its name,
 * its state beside it.
 */
import { CutButton, TextLink } from '@/components/look';
import { RunTrail } from '@/components/run/RunPage';
import { Body, Headline, Title } from '@/components/ui/ds';
import { PAGE_VIEWS, setChip } from '@/lib/chipAddress';
import { titleOf } from '@/lib/factory';
import type { RunDetail, StepView } from '@/lib/runView';
import type { PartHead } from '@/lib/stepPart';
import { summaryShown } from '@/lib/transcript';
import { StateTag } from '../part/PartHead';
import { TryPicker } from '../part/TryPicker';

/** A link of the page to one of its own views, in place of the chip shown, the page where it was scrolled. */
const toView = (chip: string) => ({
  to: '.' as const,
  search: (prev: { chip?: string }) => setChip(prev, chip),
  replace: true,
  resetScroll: false,
});

/**
 * The head.
 * @param props.run The run.
 * @param props.step The step.
 * @param props.head Its part's head, for its state.
 * @param props.title Its title in its own words, null for its name and its state.
 * @param props.told Whether there is something it was told.
 * @param props.said Whether it said something, which its full report draws.
 */
export function WholeHead({
  run,
  step,
  head,
  title,
  told,
  said,
}: {
  run: RunDetail;
  step: StepView;
  head: PartHead;
  title: string | null;
  told: boolean;
  said: boolean;
}) {
  return (
    <header aria-label="The step" className="flex min-w-0 flex-col gap-3">
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
        <RunTrail runId={run.id} name={titleOf(run)} step={step.name} />
        {title !== null && <StateTag head={head} />}
        {told && (
          <CutButton quiet className="ml-auto" {...toView(PAGE_VIEWS.told)}>
            Instructions
          </CutButton>
        )}
      </div>
      {title === null ? (
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          <Title size="large" component="h1" className="min-w-0 break-words">
            {step.name}
          </Title>
          <StateTag head={head} />
        </div>
      ) : (
        <Headline size="small" component="h1" data-step-title className="max-w-240 min-w-0 font-body-large font-medium break-words">
          {summaryShown(title)}
        </Headline>
      )}
      {(said || step.tries.length > 1) && (
        <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2">
          <TryPicker step={step.name} tries={step.tries} shown={step.shown} />
          {said && (
            <Body size="small" component="span">
              <TextLink {...toView(PAGE_VIEWS.report)} data-full-report className="underline">
                {step.tries.some((t) => t.round > 1) ? "This round's full report" : 'Its full report'}
              </TextLink>
            </Body>
          )}
        </div>
      )}
    </header>
  );
}
