import { createFileRoute } from '@tanstack/react-router';
import { StepLoadFailed } from '../components/step/StepRead';
import { StepPage } from '../components/step/StepPage';
import { chipSearch } from '../lib/chipAddress';
import { loadStepPage } from '../lib/routeLoads';

/**
 * The page of a run's step, at /factories/$factory/runs/$runId/steps/$step: `$runId_` draws it on its own, not inside the run's page,
 * which has no outlet for it. A run of another factory, or of the default one, is loaded again at the address it belongs at
 * (`loadStepPage`).
 */
export const Route = createFileRoute('/factories/$factory_/runs/$runId_/steps/$step')({
  validateSearch: chipSearch,
  loader: ({ context, params, location }) => loadStepPage(context.queryClient, params, location.searchStr, 'step'),
  staticData: { frame: 'bleed' },
  component: Page,
  errorComponent: Failed,
});

/** The step's page, read off its address. */
function Page() {
  const { runId, step } = Route.useParams();
  return <StepPage runId={runId} name={step} gone={Route.useLoaderData().gone} />;
}

/** That the run could not be loaded, and why. */
function Failed({ error }: { error: unknown }) {
  const { runId, step } = Route.useParams();
  return <StepLoadFailed runId={runId} name={step} error={error} />;
}
