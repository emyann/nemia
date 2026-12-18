/**
 * One check of a try, by its name and its verdict: a try with several checks says which passed and which did not.
 * @param props.check The check, as the try's record holds it.
 */
import type { StepView } from '@/lib/runView';
import { Body } from '@/components/ui/ds';
import { CheckVerdictWords } from '../Closeout';

/** A check of a try. */
type Check = NonNullable<StepView['tries'][number]['checks']>[number];

export function CheckLine({ check }: { check: Check }) {
  return (
    <Body size="small" component="div" data-check={check.name}>
      <span className="font-mono">{check.name}</span> · <CheckVerdictWords verdict={check.verdict} />
    </Body>
  );
}
