import { createFileRoute } from '@tanstack/react-router';
import { WorkflowStepEdit } from '../components/workflow/WorkflowStepEdit';
import { WorkflowTrail } from '../components/workflow/WorkflowPage';
import { stepQuery, workflowQuery } from '../lib/api/workflows.ts';
import { pagePlaceOf } from '../lib/factories';
import { ReadTrouble } from '@/components/frame/ReadTrouble';

/**
 * The page that edits a workflow's step file, at /workflows/$from/$workflow/$step/edit: `$step_` draws it on its own, as the step's page
 * is drawn. It is read in no factory, on the repository its search names (`?repo=`).
 */
export const Route = createFileRoute('/workflows_/$from/$workflow_/$step_/edit')({
  validateSearch: (search: Record<string, unknown>) => pagePlaceOf(search),
  loaderDeps: ({ search: { repo } }) => ({ ...(repo && { repo }) }),
  loader: ({ context, params, deps }) =>
    Promise.all([
      context.queryClient.ensureQueryData(stepQuery(params.from, params.workflow, params.step, { ...deps })),
      context.queryClient.ensureQueryData(workflowQuery(params.from, params.workflow, { ...deps })),
    ]),
  component: Page,
  errorComponent: ({ error }) => <Failed error={error} />,
});

/** The edit page, read off its address. */
function Page() {
  const { from, workflow, step } = Route.useParams();
  return <WorkflowStepEdit from={from} workflow={workflow} step={step} place={{ ...Route.useSearch() }} />;
}

/** That the step could not be loaded, and why, under where its page is. */
function Failed({ error }: { error: unknown }) {
  const { from, workflow, step } = Route.useParams();
  return (
    <div className="space-y-3">
      <WorkflowTrail from={from} workflow={workflow} step={step} place={{ ...Route.useSearch() }} />
      <ReadTrouble what="this step" error={error} />
    </div>
  );
}
