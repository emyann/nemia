import { createFileRoute } from '@tanstack/react-router';
import { StepLoadFailed } from '../components/step/StepRead';
import { SessionPage } from '../components/step/session/SessionPage';
import { loadStepPage } from '../lib/routeLoads';

/**
 * The page of a step's session, at /factories/$factory/runs/$runId/steps/$step/session: `$step_` draws it on its own, not inside the
 * step's page, which has no outlet for it. A run of another factory, or of the default one, is loaded again at the address it belongs at
 * (`loadStepPage`).
 */
export const Route = createFileRoute('/factories/$factory_/runs/$runId_/steps/$step_/session')({
  loader: ({ context, params, location }) => loadStepPage(context.queryClient, params, location.searchStr, 'session'),
  staticData: { frame: 'bleed' },
  component: Page,
  errorComponent: Failed,
});

/** The session's page, read off its address. */
function Page() {
  const { runId, step } = Route.useParams();
  return <SessionPage runId={runId} name={step} gone={Route.useLoaderData().gone} />;
}

/** That the run could not be loaded, and why. */
function Failed({ error }: { error: unknown }) {
  const { runId, step } = Route.useParams();
  return <StepLoadFailed runId={runId} name={step} session error={error} />;
}
