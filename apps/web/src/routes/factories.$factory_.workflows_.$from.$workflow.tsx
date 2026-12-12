import { createFileRoute } from '@tanstack/react-router';
import { WorkflowTrail, WorkflowPage } from '../components/workflow/WorkflowPage';
import { prefetchTriggers } from '@/lib/api/factories';
import { loadWorkflow, workflowSearch } from '@/lib/routeLoads';
import { ReadTrouble } from '@/components/frame/ReadTrouble';

/**
 * The page of a workflow, at /factories/$factory/workflows/$from/$workflow: `workflows_` draws it on its own, not inside the Workflows
 * page, which has no outlet for it. `?build=true` opens the builder of one of yours; `?tab=files` opens its Files tab, `file` and `agent`
 * the file shown. It is read in the factory its path names, on the
 * repository its search names (`?repo=`).
 */
export const Route = createFileRoute('/factories/$factory_/workflows_/$from/$workflow')({
  staticData: { frame: 'wide' },
  validateSearch: workflowSearch,
  loaderDeps: ({ search }) => ({ repo: search.repo }),
  loader: ({ context, deps, params }) =>
    Promise.all([
      loadWorkflow(context.queryClient, { ...deps, factory: params.factory }, params.from),
      prefetchTriggers(context.queryClient, params.factory),
    ]),
  component: Page,
  errorComponent: Failed,
});

/** The workflow's page, read off its address. */
function Page() {
  const { factory, from, workflow } = Route.useParams();
  const { build, repo, tab, file, agent, under } = Route.useSearch();
  return (
    <WorkflowPage
      from={from}
      name={workflow}
      address={{ factory, ...(repo && { repo }) }}
      building={build ?? false}
      files={tab === 'files' ? { file, agent, under } : null}
    />
  );
}

/** That the workflow could not be loaded, and why, under where its page is. */
function Failed({ error }: { error: unknown }) {
  const { factory, from, workflow } = Route.useParams();
  const { repo } = Route.useSearch();
  return (
    <div className="space-y-3">
      <WorkflowTrail from={from} workflow={workflow} place={{ factory, ...(repo && { repo }) }} />
      <ReadTrouble what="this workflow" error={error} />
    </div>
  );
}
