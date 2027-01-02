import { createFileRoute } from '@tanstack/react-router';
import { AgentPage } from '../components/agent/AgentPage';
import { FactoryAgentPage } from '../components/agent/FactoryAgentPage';
import { definitionStatsSearch, loadAgent, loadFactoryAgent } from '@/lib/routeLoads';
import { ReadTrouble } from '@/components/look';

/**
 * The page of an agent read in a factory, at /factories/$factory/agents/$agent: the factory's own, drawn read only as B5 draws it, or a
 * repository's where the search says so (`?from=repo`), on the repository it names, drawn as the agent page is.
 */
export const Route = createFileRoute('/factories/$factory_/agents_/$agent')({
  validateSearch: definitionStatsSearch,
  loaderDeps: ({ search }) => ({ from: search.from ?? 'factory', repo: search.repo }),
  loader: ({ context, deps: { from, repo }, params }) =>
    from === 'factory'
      ? loadFactoryAgent(context.queryClient, params.agent, params.factory)
      : loadAgent(context.queryClient, from, params.agent, { factory: params.factory, ...(repo && { repo }) }),
  component: Page,
  errorComponent: ({ error }) => <ReadTrouble what="this agent" error={error} />,
});

/** The agent's page, read off its address. */
function Page() {
  const { factory, agent } = Route.useParams();
  const { from, repo, range } = Route.useSearch();
  if (from === undefined) return <FactoryAgentPage name={agent} factory={factory} range={range ?? 7} />;
  return <AgentPage from={from} name={agent} place={{ factory, ...(repo && { repo }) }} />;
}
