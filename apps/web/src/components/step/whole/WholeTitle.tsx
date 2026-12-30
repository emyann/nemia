/**
 * The title of a step drawn whole: its closeout's summary or the message it is served with, its rounds or tries, and the ways to its full
 * report and to who asked for each of its fields. A step with none of them draws nothing here: its name is its title, said by what stands
 * over this.
 */
import { Body, Title } from 'ui/ds';
import { PAGE_VIEWS } from '@/lib/chipAddress';
import type { StepView } from '@/lib/runView';
import { summaryShown } from '@/lib/transcript';
import { TryPicker } from '../part/TryPicker';
import { ToChip, type ChipWay } from '@/components/look';

/**
 * The title.
 * @param props.step The step.
 * @param props.title Its title in its own words, null for none.
 * @param props.said Whether it said something, which its full report draws.
 * @param props.fields Whether who asked for its fields is known.
 * @param props.way The way to its views.
 * @param props.level The heading it is, by what stands over it.
 */
export function WholeTitle({
  step,
  title,
  said,
  fields,
  way,
  level,
}: {
  step: StepView;
  title: string | null;
  said: boolean;
  fields: boolean;
  way: ChipWay;
  level: 'h1' | 'h3';
}) {
  return (
    <>
      {title !== null && (
        <Title
          size="large"
          component={level}
          data-step-title
          className="max-w-240 min-w-0 break-words @lg/page:text-headline-small @lg/page:font-headline-small"
        >
          <span className="block font-body-large font-medium">{summaryShown(title)}</span>
        </Title>
      )}
      {(said || fields || step.tries.length > 1) && (
        <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2">
          <TryPicker step={step.name} tries={step.tries} shown={step.shown} />
          {said && (
            <Body size="small" component="span" data-full-report>
              <ToChip way={way} chip={PAGE_VIEWS.report} className="underline">
                Its full report
              </ToChip>
            </Body>
          )}
          {fields && (
            <Body size="small" component="span" data-its-fields>
              <ToChip way={way} chip={PAGE_VIEWS.fields} className="underline">
                Its fields
              </ToChip>
            </Body>
          )}
        </div>
      )}
    </>
  );
}
