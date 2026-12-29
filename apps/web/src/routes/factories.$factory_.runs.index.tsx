import { createFileRoute, redirect, useNavigate } from '@tanstack/react-router';
import { loadRuns, runsSearch } from '@/lib/routeLoads';
import { RunsFailed, RunsLoading, RunsPage } from '../components/run/RunsPage';
import { trailSearch } from '../lib/finished';

/** The runs of the factory its path names, the page's tab, its trail through the finished runs and its label selector in its search. */
export const Route = createFileRoute('/factories/$factory_/runs/')({
  validateSearch: runsSearch,
  loaderDeps: ({ search }) => ({ older: search.older, l: search.l }),
  loader: ({ context, deps, params }) =>
    loadRuns(context.queryClient, { ...deps, factory: params.factory }, () => {
      throw redirect({
        to: '/factories/$factory/runs',
        params,
        search: (prev) => ({ ...trailSearch(prev, []), tab: 'finished' }),
        replace: true,
      });
    }),
  component: Page,
  staticData: { frame: 'bleed' },
  pendingComponent: RunsLoading,
  errorComponent: RunsFailed,
});

/** The runs page, read off its address; a press on a tab or on the label tag's cross is written to it, the open bar kept. */
function Page() {
  const search = Route.useSearch();
  const { factory } = Route.useParams();
  const navigate = useNavigate({ from: Route.fullPath });
  return (
    <RunsPage
      at={{ ...search, factory }}
      onMove={({ tab, older, l }) => void navigate({ search: (prev) => ({ ...prev, tab, older, l }), resetScroll: false })}
    />
  );
}
