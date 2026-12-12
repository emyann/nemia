import { createFileRoute } from '@tanstack/react-router';
import { StatsPage } from '@/components/stats/StatsPage';
import { statsSearch } from '@/lib/routeLoads';

/**
 * A factory's Stats page, at /factories/$factory/stats: its numbers over the last week, 2 weeks or month against the window before, in
 * five tabs. The tab, the range and the selected row are the address's search; each tab reads its own view when it draws.
 */
export const Route = createFileRoute('/factories/$factory_/stats')({
  staticData: { frame: 'wide' },
  validateSearch: statsSearch,
  component: FactoryStatsPage,
});

/** The factory's Stats page, on the tab and range its address names. */
function FactoryStatsPage() {
  const { factory } = Route.useParams();
  const { tab, range, row } = Route.useSearch();
  return <StatsPage factory={factory} tab={tab ?? 'overview'} range={range ?? 7} row={row} />;
}
