import { useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { FactorySkills } from '@/components/factory/FactorySkills';
import { ReadTrouble } from '@/components/frame/ReadTrouble';
import { Body } from '@/components/ui/ds';
import { factoriesQuery } from '@/lib/api/factories';
import { factorySkillTableQuery } from '@/lib/api/skills';

/**
 * A factory's Skills page, at /factories/$factory/skills: one table of every skill the factory reaches, with where each is held, which
 * sessions are offered it and its switch. It waits for the factories, then reads the table of a factory a person made.
 */
export const Route = createFileRoute('/factories/$factory_/skills')({
  staticData: { frame: 'reading' },
  loader: async ({ context, params }) => {
    const factories = await context.queryClient.ensureQueryData(factoriesQuery);
    if (factories.some((f) => f.name === params.factory && !f.default))
      await context.queryClient.ensureQueryData(factorySkillTableQuery(params.factory));
  },
  component: FactorySkillsPage,
  errorComponent: ({ error }) => <ReadTrouble what="the skills" error={error} className="p-4" />,
});

/** The factory's Skills page, or the line that says there is no such factory, or that the default one has no record to switch skills in. */
function FactorySkillsPage() {
  const { factory: name } = Route.useParams();
  const { data: factories } = useSuspenseQuery(factoriesQuery);
  const factory = factories.find((f) => f.name === name);
  if (factory === undefined)
    return (
      <Body size="medium" data-no-factory={name} colorRole="on-surface-variant">
        No factory is named {name}: every factory is listed on Home.
      </Body>
    );
  if (factory.default)
    return (
      <Body size="medium" data-default-factory colorRole="on-surface-variant">
        The default factory has no file, so no skill can be turned off in it: that is for the factories a person makes.
      </Body>
    );
  return <FactorySkills name={name} />;
}
