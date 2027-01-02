import { createFileRoute } from '@tanstack/react-router';
import { WorkflowPage } from '../components/workflow/WorkflowPage';
import { loadWorkflow, workflowSearch } from '@/lib/routeLoads';
import { ReadTrouble } from '@/components/look';

/**
 * The page of a workflow, at /workflows/$from/$workflow: `workflows_` draws it on its own, not inside the Workflows page, which
 * has no outlet for it. `?build=true` opens the builder of one of yours; `?tab=files` opens its Files tab, `file` and `agent` the file
 * shown. It is read in no factory, on the repository
 * its search names (`?repo=`).
 */
export const Route = createFileRoute('/workflows_/$from/$workflow')({
  staticData: { frame: 'wide' },
  validateSearch: workflowSearch,
  loaderDeps: ({ search }) => ({ repo: search.repo }),
  loader: ({ context, deps, params }) => loadWorkflow(context.queryClient, { ...deps }, params.from),
  component: Page,
  errorComponent: ({ error }) => <ReadTrouble what="this workflow" error={error} />,
});

/** The workflow's page, read off its address. */
function Page() {
  const { from, workflow } = Route.useParams();
  const { build, repo, tab, file, agent, under } = Route.useSearch();
  return (
    <WorkflowPage
      from={from}
      name={workflow}
      address={{ ...(repo && { repo }) }}
      building={build ?? false}
      files={tab === 'files' ? { file, agent, under } : null}
    />
  );
}
