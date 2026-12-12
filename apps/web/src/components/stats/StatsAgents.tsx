import { EmptyState } from '@/components/ui/ds';
import type { StatsTabProps } from '@/lib/stats';

/**
 * The Agents tab of a factory's Stats page, while it is being built: it says so and reads nothing. The part that builds the tab
 * replaces this file.
 * @param _props What each tab is handed, which this one does not read.
 */
export function StatsAgents(_props: StatsTabProps) {
  return (
    <div data-stats-coming="agents">
      <EmptyState title="Agents are coming" description="This tab is being built. Overview has this factory's numbers today." />
    </div>
  );
}
