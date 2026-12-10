import { createFileRoute } from '@tanstack/react-router';
import { ReadTrouble } from '@/components/frame/ReadTrouble';
import { RolesPage } from '@/components/role/RolesPage';
import { clusterRoleBindingsQuery, clusterRolesQuery, ungrantedQuery } from '@/lib/api/roles';

/**
 * Settings' Roles, at /roles: the store's roles and bindings and every call no role granted (`RolesPage`). Its loader reads the
 * ClusterRoles, the ClusterRoleBindings and the calls; a read that fails is said by the page's own section.
 */
export const Route = createFileRoute('/roles')({
  staticData: { frame: 'reading' },
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.prefetchQuery(clusterRolesQuery),
      context.queryClient.prefetchQuery(clusterRoleBindingsQuery),
      context.queryClient.prefetchQuery(ungrantedQuery()),
    ]),
  component: () => <RolesPage />,
  errorComponent: ({ error }) => <ReadTrouble what="the roles" error={error} className="p-4" />,
});
