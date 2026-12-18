/**
 * The caps the step proposes for the steps after it, or set once a person approved them: each step, its amount and why. Drawn only where
 * the step's gate carries budgets; editing them stays the gate's.
 */
import { Actor } from '../../actor/Actor';
import { timeOfDay } from '@/lib/timeOfDay';
import type { StepView } from '@/lib/runView';
import { Body, Label } from '@/components/ui/ds';

/**
 * The caps section of `step`, nothing where its gate names none.
 * @param props.step The step.
 */
export function SideCaps({ step }: { step: StepView }) {
  const budgets = step.gate?.budgets;
  if (!budgets) return null;
  const approval = step.gate?.approval;
  return (
    <section data-side-caps aria-label="Caps" className="min-w-0 space-y-2">
      <Label size="medium" component="h3" colorRole="on-surface-variant" className="uppercase">
        {budgets.from === 'proposed' ? 'Caps it proposes' : 'Caps it set'}
      </Label>
      {budgets.from === 'approved' && approval && (
        <div className="flex flex-wrap items-center gap-x-2 text-on-surface-variant">
          <Actor actor={approval.actor} />
          <Body size="small" component="span">
            {timeOfDay(new Date(approval.at))}
          </Body>
        </div>
      )}
      <ul className="space-y-1.5">
        {budgets.steps.map((row) => (
          <li
            key={row.step}
            data-cap={row.step}
            className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 @sm:grid-cols-[8rem_auto_minmax(0,1fr)]"
          >
            <Body size="small" component="span" className="truncate font-mono">
              {row.step}
            </Body>
            <Body size="medium" component="span" className="font-mono">
              {row.said}
            </Body>
            {row.why && (
              <Body
                size="small"
                component="span"
                colorRole="on-surface-variant"
                title={row.why}
                className="col-span-2 truncate @sm:col-span-1"
              >
                {row.why}
              </Body>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
