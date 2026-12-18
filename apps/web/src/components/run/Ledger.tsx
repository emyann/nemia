/**
 * The run's ledger, on its page: every step as a closed row (`StepRow`), in the run's order, each at its anchor (`#step-<name>`), where
 * the asks at the top of the page, the graph's packets, the result and a step's Got point. A row says what the run alone says of its step;
 * pressing it opens the step in the side sheet, which reads it.
 */
import { useQuery } from '@tanstack/react-query';
import { agentsQuery } from '@/lib/api/agents';
import type { RunDetail } from '@/lib/runView';
import { StepRow } from './StepRow';
import { Label } from '@/components/ui/ds';

/** Every step of the run `run`, a closed row each, the agents' roles read for their heads. */
export function Ledger({ run }: { run: RunDetail }) {
  const agents = useQuery(agentsQuery);
  return (
    <section aria-label="Every step" data-ledger={run.steps.length} className="space-y-4">
      <Label size="large" component="h2" colorRole="on-surface-variant">
        Every step
      </Label>
      {run.steps.map((step) => (
        <StepRow key={step.name} run={run} step={step.name} agents={agents.data} />
      ))}
    </section>
  );
}
