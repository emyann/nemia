import { useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { ReadTrouble } from '@/components/frame/ReadTrouble';
import { Body } from '@/components/ui/ds';
import { RolesPage } from '@/components/role/RolesPage';
import { factoriesQuery } from '@/lib/api/factories';
import { clusterRoleBindingsQuery, clusterRolesQuery, roleBindingsQuery, rolesQuery, ungrantedQuery } from '@/lib/api/roles';

/**
 * A factory's roles, at /factories/$factory/roles: `$factory_` draws it on its own, as its settings are, which it sits under. It waits for
 * the factories, then reads the factory's Roles and RoleBindings, the ClusterRoles and ClusterRoleBindings and the calls no role granted; a
 * name no factory has, and the default factory, which keeps no file, are said so.
 */
export const Route = createFileRoute('/factories/$factory_/roles')({
  staticData: { frame: 'reading' },
  loader: async ({ context, params }) => {
    const factories = await context.queryClient.ensureQueryData(factoriesQuery);
    if (factories.some((f) => f.name === params.factory && !f.default))
      await Promise.all([
        context.queryClient.prefetchQuery(rolesQuery(params.factory)),
        context.queryClient.prefetchQuery(roleBindingsQuery(params.factory)),
        context.queryClient.prefetchQuery(clusterRolesQuery),
        context.queryClient.prefetchQuery(clusterRoleBindingsQuery),
        context.queryClient.prefetchQuery(ungrantedQuery(params.factory)),
      ]);
  },
  component: FactoryRoles,
  errorComponent: ({ error }) => <ReadTrouble what="the factories" error={error} className="p-4" />,
});

/** The factory's roles page, or the line that says there is no such factory, or that the default one keeps none. */
function FactoryRoles() {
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
        The default factory keeps no roles of its own: the store's are on the Roles page of Settings.
      </Body>
    );
  return <RolesPage factory={name} />;
}
