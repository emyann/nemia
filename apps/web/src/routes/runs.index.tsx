import { createFileRoute, redirect, useNavigate } from '@tanstack/react-router';
import { loadRuns, runsSearch } from '@/lib/routeLoads';
import { RunsFailed, RunsLoading, RunsPage } from '../components/run/RunsPage';
import { trailSearch } from '../lib/finished';

/** The runs of every factory, the page's tab, its trail through the finished runs and its label selector in its search. */
export const Route = createFileRoute('/runs/')({
  validateSearch: runsSearch,
  loaderDeps: ({ search }) => ({ older: search.older, l: search.l }),
  loader: ({ context, deps }) =>
    loadRuns(context.queryClient, { ...deps, factory: undefined }, () => {
      throw redirect({ to: '/runs', search: (prev) => ({ ...trailSearch(prev, []), tab: 'finished' }), replace: true });
    }),
  component: Page,
  staticData: { frame: 'bleed' },
  pendingComponent: RunsLoading,
  errorComponent: RunsFailed,
});

/** The runs page, read off its address; a press on a tab or on the label tag's cross is written to it, the open bar kept. */
function Page() {
  const search = Route.useSearch();

  const navigate = useNavigate({ from: Route.fullPath });
  return (
    <RunsPage
      at={{ ...search }}
      onMove={({ tab, older, l }) => void navigate({ search: (prev) => ({ ...prev, tab, older, l }), resetScroll: false })}
    />
  );
}
