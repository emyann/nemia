import { useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { FactoryPermissionsPage } from '@/components/factory/FactoryPermissions';
import { ReadTrouble } from '@/components/frame/ReadTrouble';
import { Body } from '@/components/ui/ds';
import { factoriesQuery, factoryPermissionsQuery } from '@/lib/api/factories';
import { ensured } from '@/lib/ensured';

/**
 * A factory's Permissions page, at /factories/$factory/permissions: the permission rules of its home's and volumes' settings and what each
 * step can reach. It waits for the factories, then reads the permissions of a factory a person made.
 */
export const Route = createFileRoute('/factories/$factory_/permissions')({
  staticData: { frame: 'reading' },
  loader: async ({ context, params }) => {
    const factories = await ensured(() => context.queryClient.ensureQueryData(factoriesQuery));
    if (factories.some((f) => f.name === params.factory && !f.default))
      await context.queryClient.ensureQueryData(factoryPermissionsQuery(params.factory));
  },
  component: FactoryPermissionsRoute,
  errorComponent: ({ error }) => <ReadTrouble what="the permissions" error={error} className="p-4" />,
});

/** The factory's Permissions page, or the line that says there is no such factory, or that the default one has no settings of its own. */
function FactoryPermissionsRoute() {
  const { factory: name } = Route.useParams();
  const { data: factories } = useSuspenseQuery(factoriesQuery);
  const factory = factories.find((f) => f.name === name);
  if (factory === undefined)
    return (
      <Body size="medium" data-no-factory={name} colorRole="on-surface-variant">
        No factory named {name}.
      </Body>
    );
  if (factory.default)
    return (
      <Body size="medium" data-default-factory colorRole="on-surface-variant">
        The default factory has no permissions.
      </Body>
    );
  return <FactoryPermissionsPage name={name} />;
}
