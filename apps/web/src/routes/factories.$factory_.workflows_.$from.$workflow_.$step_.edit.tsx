import { createFileRoute } from '@tanstack/react-router';
import { WorkflowStepEdit } from '../components/workflow/WorkflowStepEdit';
import { WorkflowTrail } from '../components/workflow/WorkflowPage';
import { stepQuery, workflowQuery } from '../lib/api/workflows.ts';
import { pagePlaceOf } from '../lib/factories';
import { ReadTrouble } from '@/components/frame/ReadTrouble';

/**
 * The page that edits a workflow's step file, at /factories/$factory/workflows/$from/$workflow/$step/edit: `$step_` draws it on its own.
 * It is read in the factory its path names, on the repository its search names (`?repo=`).
 */
export const Route = createFileRoute('/factories/$factory_/workflows_/$from/$workflow_/$step_/edit')({
  validateSearch: (search: Record<string, unknown>) => pagePlaceOf(search),
  loaderDeps: ({ search: { repo } }) => ({ ...(repo && { repo }) }),
  loader: ({ context, params, deps }) =>
    Promise.all([
      context.queryClient.ensureQueryData(stepQuery(params.from, params.workflow, params.step, { ...deps, factory: params.factory })),
      context.queryClient.ensureQueryData(workflowQuery(params.from, params.workflow, { ...deps, factory: params.factory })),
    ]),
  component: Page,
  errorComponent: ({ error }) => <Failed error={error} />,
});

/** The edit page, read off its address. */
function Page() {
  const { factory, from, workflow, step } = Route.useParams();
  return <WorkflowStepEdit from={from} workflow={workflow} step={step} place={{ ...Route.useSearch(), factory }} />;
}

/** That the step could not be loaded, and why, under where its page is. */
function Failed({ error }: { error: unknown }) {
  const { factory, from, workflow, step } = Route.useParams();
  return (
    <div className="space-y-3">
      <WorkflowTrail from={from} workflow={workflow} step={step} place={{ ...Route.useSearch(), factory }} />
      <ReadTrouble what="this step" error={error} />
    </div>
  );
}
