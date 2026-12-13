import { createFileRoute } from '@tanstack/react-router';
import { StatsAcross } from '@/components/stats/StatsAcross';
import { statsRangeSearch } from '@/lib/routeLoads';

/**
 * The rail's Stats, at /stats: every factory side by side and the machine they share, over the last 7, 14 or 30 days against the same
 * number of days before. The range is the address's search, left out at the week; each factory's row links to its own Stats page.
 */
export const Route = createFileRoute('/stats')({
  staticData: { frame: 'wide' },
  validateSearch: statsRangeSearch,
  component: StatsRoute,
});

/** The page across factories, on the range its address names. */
function StatsRoute() {
  const { range } = Route.useSearch();
  return <StatsAcross range={range ?? 7} />;
}
