import { createFileRoute } from '@tanstack/react-router';
import { AgentPage } from '../components/agent/AgentPage';
import { loadAgent } from '@/lib/routeLoads';
import { pagePlaceOf } from '../lib/factories';
import { ReadTrouble } from '@/components/look';

/**
 * The page of an agent, at /agents/$from/$agent: `agents_` draws it on its own, not inside the Agents page, which has no outlet for it. A
 * factory's own agent, or a repository's, is read in its factory, under its path (`/factories/$factory/agents/$agent`); here the default
 * one serves it, on the repository the search names.
 */
export const Route = createFileRoute('/agents_/$from/$agent')({
  validateSearch: pagePlaceOf,
  loaderDeps: ({ search }) => ({ repo: search.repo }),
  loader: ({ context, deps, params }) => loadAgent(context.queryClient, params.from, params.agent, deps),
  component: Page,
  errorComponent: ({ error }) => <ReadTrouble what="this agent" error={error} />,
});

/** The agent's page, read off its address. */
function Page() {
  const { from, agent } = Route.useParams();
  return <AgentPage from={from} name={agent} place={Route.useSearch()} />;
}
