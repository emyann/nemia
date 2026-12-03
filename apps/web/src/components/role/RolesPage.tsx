import { useQuery } from '@tanstack/react-query';
import { ReadTrouble } from '@/components/frame/ReadTrouble';
import { Reading, ReadingLines, SectionHead } from '@/components/look';
import { factoryLevel, Trail } from '@/components/nav/Trail';
import {
  clusterRoleBindingsQuery,
  clusterRolesQuery,
  roleBindingsQuery,
  rolesQuery,
  ungrantedQuery,
} from '@/lib/api/roles';
import { RoleBindings } from './RoleBindings';
import { RoleRules } from './RoleRules';
import { UngrantedCalls } from './UngrantedCalls';

/** A section's place while its read is out. */
function SectionReading({ label }: { label: string }) {
  return (
    <Reading label={label}>
      <ReadingLines widths={['w-3/4', 'w-2/3']} className="gap-2 text-body-medium" />
    </Reading>
  );
}

/**
 * Who may do what, and what was tried that nobody granted, at the store's level (`factory` none): the ClusterRoles and
 * ClusterRoleBindings and every call no role granted; at a factory's level: its Roles and RoleBindings beside the ClusterRoles and
 * ClusterRoleBindings that reach it, and the calls that reached it. Each rule shows the command word that serves it; each call no role
 * granted is offered as a rule to add (`UngrantedCalls`), a write of the person's own, since no agent may write one.
 * @param factory The factory the page is of; none for the store's.
 */
export function RolesPage({ factory }: { factory?: string }) {
  const own = factory !== undefined;
  const ownRoles = useQuery({ ...rolesQuery(factory ?? ''), enabled: own });
  const ownBindings = useQuery({ ...roleBindingsQuery(factory ?? ''), enabled: own });
  const clusterRoles = useQuery(clusterRolesQuery);
  const clusterBindings = useQuery(clusterRoleBindingsQuery);
  const ungranted = useQuery(ungrantedQuery);
  const roles = own ? ownRoles : undefined;
  const roleRead = [...(roles?.data ?? []), ...(clusterRoles.data ?? [])];
  const bindingRead = [...(own ? (ownBindings.data ?? []) : []), ...(clusterBindings.data ?? [])];
  const rows = (ungranted.data ?? []).filter((row) => factory === undefined || row.request.factory === factory);
  const rolesFailed = ownRoles.error ?? clusterRoles.error;
  const bindingsFailed = ownBindings.error ?? clusterBindings.error;
  const rolesWait = clusterRoles.data === undefined || (own && ownRoles.data === undefined);
  const bindingsWait = clusterBindings.data === undefined || (own && ownBindings.data === undefined);
  const state = rolesFailed || bindingsFailed || ungranted.isError ? 'refused' : rolesWait || bindingsWait || ungranted.isPending ? 'reading' : 'loaded';
  return (
    <article data-roles-page={state} data-roles-factory={factory} className="flex w-full flex-col gap-10">
      <header className="flex flex-col gap-3">
        {own && <Trail levels={[...factoryLevel(factory), { name: 'Settings' }, { name: 'Roles' }]} />}
        <div className="flex flex-col gap-1">
          <h1 className="text-title-large">Roles</h1>
          <p className="text-body-medium text-on-surface-variant">
            Who may do what{own ? ` in ${factory}` : ''}. Roles and bindings are written by you alone: no agent may write one.
          </p>
        </div>
      </header>
      <section data-section="roles" aria-label="Roles" className="flex flex-col gap-4">
        <SectionHead count={roleRead.length} word="Roles" tone="rest" />
        {rolesFailed ? (
          <ReadTrouble what="the roles" error={rolesFailed} />
        ) : rolesWait ? (
          <SectionReading label="Reading the roles…" />
        ) : (
          <RoleRules roles={roleRead} />
        )}
      </section>
      <section data-section="bindings" aria-label="Bindings" className="flex flex-col gap-4">
        <SectionHead count={bindingRead.length} word="Bindings" tone="rest" />
        {bindingsFailed ? (
          <ReadTrouble what="the bindings" error={bindingsFailed} />
        ) : bindingsWait ? (
          <SectionReading label="Reading the bindings…" />
        ) : (
          <RoleBindings bindings={bindingRead} />
        )}
      </section>
      <section data-section="ungranted" aria-label="Calls no role granted" className="flex flex-col gap-4">
        <SectionHead count={rows.length} word="Calls no role granted" tone={rows.length === 0 ? 'rest' : 'yours'} />
        {ungranted.isError ? (
          <ReadTrouble what="the calls no role granted" error={ungranted.error} />
        ) : ungranted.data === undefined || rolesWait || bindingsWait ? (
          <SectionReading label="Reading the calls no role granted…" />
        ) : rolesFailed || bindingsFailed ? (
          <ReadTrouble what="the roles the calls are judged by" error={rolesFailed ?? bindingsFailed} />
        ) : (
          <UngrantedCalls rows={rows} roles={roleRead} bindings={bindingRead} atStore={!own} />
        )}
      </section>
    </article>
  );
}
