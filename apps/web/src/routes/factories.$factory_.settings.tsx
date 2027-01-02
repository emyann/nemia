import { createFileRoute } from '@tanstack/react-router';
import { FactorySettings } from '@/components/factory/FactorySettings';
import { FrameGrid, ReadTrouble } from '@/components/look';
import { factoriesQuery, factoryInstructionQuery, factoryRulesQuery, factoryTriggersQuery } from '@/lib/api/factories';
import { factoryProgramsQuery } from '@/lib/api/programs';
import { ensured } from '@/lib/ensured';
import { nemiaQuery } from '@/lib/api/nemia';
import { appliedAgentsQuery, appliedTemplateQuery, appliedWorkflowsQuery } from '@/lib/api/templates';
import { settingsSearch } from '@/lib/factorySettings';

/**
 * A factory's settings, at /factories/$factory/settings: `$factory_` draws it on its own, not inside the factory's route, which has no
 * outlet for it, and `bleed`, as Runs is. It waits for the factories, then prefetches the rules, the instruction, the triggers and, where
 * its template keeps programs, the programs of a factory a person made, each of which says why it does not read in its own place, and,
 * for a templated one, the template it applied with its workflows and agents, which its Template tab draws; the default factory and a
 * name no factory has ask for none. The open tab, the reader and the picked node of the template are kept in the search
 * (`settingsSearch`).
 */
export const Route = createFileRoute('/factories/$factory_/settings')({
  staticData: { frame: 'bleed' },
  validateSearch: settingsSearch,
  loader: async ({ context, params }) => {
    const factories = await ensured(() => context.queryClient.ensureQueryData(factoriesQuery));
    void context.queryClient.prefetchQuery(nemiaQuery);
    const factory = factories.find((f) => f.name === params.factory);
    if (factory !== undefined && !factory.default)
      await Promise.all([
        context.queryClient.prefetchQuery(factoryRulesQuery(params.factory)),
        context.queryClient.prefetchQuery(factoryInstructionQuery(params.factory)),
        context.queryClient.prefetchQuery(factoryTriggersQuery(params.factory)),
        ...(factory.template === null
          ? []
          : [
              context.queryClient.prefetchQuery(factoryProgramsQuery(params.factory)),
              context.queryClient.prefetchQuery(appliedTemplateQuery(params.factory)),
              context.queryClient.prefetchQuery(appliedWorkflowsQuery(params.factory)),
              context.queryClient.prefetchQuery(appliedAgentsQuery(params.factory)),
            ]),
      ]);
  },
  component: SettingsPage,
  errorComponent: ({ error }) => (
    <FrameGrid span="wide">
      <ReadTrouble what="the factories" error={error} />
    </FrameGrid>
  ),
});

/** The settings page of the factory its path names, its tab and reader read off the address. */
function SettingsPage() {
  const { factory } = Route.useParams();
  const search = Route.useSearch();
  return <FactorySettings name={factory} search={search} />;
}
