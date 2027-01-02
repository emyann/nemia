import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { ResourceAttributes } from 'objects';
import type { ReactNode } from 'react';
import { Reading, ReadingLines } from 'ui/parts';
import { SectionHead, ReadTrouble } from '@/components/look';
import { Title } from 'ui/ds';
import { factoryLevel, Trail } from '@/components/nav/Trail';
import {
  bindOffered,
  handOnAsksOf,
  heldBindingOf,
  heldRoleOf,
  rolesToBind,
  ungrantedOrder,
  type HeldBinding,
  type HeldRole,
} from '@/lib/roles';
import {
  clusterRoleBindingsQuery,
  clusterRolesQuery,
  mayKey,
  mayQuery,
  roleBindingsQuery,
  rolesQuery,
  ungrantedQuery,
} from '@/lib/api/roles';
import { AddAccess } from './AddAccess';
import { RoleBindings } from './RoleBindings';
import { RoleRules } from './RoleRules';
import { UngrantedCalls } from './UngrantedCalls';

/** What a section draws while its read is out: the shape of its lines. */
function SectionReading({ label }: { label: string }) {
  return (
    <Reading label={label}>
      <ReadingLines widths={['w-3/4', 'w-2/3']} className="gap-2" />
    </Reading>
  );
}

/**
 * A section of the page: its head, with its count once its read is in, and what it draws, which is its read's trouble or its wait where
 * it has either.
 */
function Section({
  name,
  word,
  count,
  tone,
  error,
  waiting,
  label,
  anchor,
  children,
}: {
  name: string;
  word: string;
  count: number;
  tone: 'rest' | 'yours';
  error: unknown;
  waiting: boolean;
  label: string;
  anchor?: string;
  children: ReactNode;
}) {
  return (
    <section data-section={name} id={anchor} aria-label={word} className="flex flex-col gap-4">
      <SectionHead count={error || waiting ? undefined : count} word={word} tone={tone} />
      {error ? <ReadTrouble what={`the ${word.toLowerCase()}`} error={error} /> : waiting ? <SectionReading label={label} /> : children}
    </section>
  );
}

/** The roles the page reads: the factory's own beside the ClusterRoles, and what stands in the way of them. */
function useRolesOf(factory: string | undefined) {
  const own = useQuery({ ...rolesQuery(factory ?? ''), select: (items) => items.map(heldRoleOf), enabled: factory !== undefined });
  const cluster = useQuery({ ...clusterRolesQuery, select: (items) => items.map(heldRoleOf) });
  return {
    items: [...(own.data ?? []), ...(cluster.data ?? [])],
    error: own.error ?? cluster.error,
    waiting: cluster.data === undefined || (factory !== undefined && own.data === undefined),
  };
}

/** The bindings the page reads: the factory's own beside the ClusterRoleBindings, and what stands in the way of them. */
function useBindingsOf(factory: string | undefined) {
  const own = useQuery({
    ...roleBindingsQuery(factory ?? ''),
    select: (items) => items.map(heldBindingOf),
    enabled: factory !== undefined,
  });
  const cluster = useQuery({ ...clusterRoleBindingsQuery, select: (items) => items.map(heldBindingOf) });
  return {
    items: [...(own.data ?? []), ...(cluster.data ?? [])],
    error: own.error ?? cluster.error,
    waiting: cluster.data === undefined || (factory !== undefined && own.data === undefined),
  };
}

/** What the factory's page lists: its own roles and bindings, and the ClusterRoles its bindings name; the store's page lists them all. */
function listedAt<
  R extends { kind: string; name: string; namespace: string | null },
  B extends { namespace: string | null; roleRef: { kind: string; name: string } },
>(factory: string | undefined, roles: readonly R[], bindings: readonly B[]) {
  if (factory === undefined) return { roles, bindings };
  const own = bindings.filter((b) => b.namespace === factory);
  const named = (role: R) => role.namespace === factory || own.some((b) => b.roleRef.kind === role.kind && b.roleRef.name === role.name);
  return { roles: roles.filter(named), bindings: own };
}

/** What the page reads: the roles and bindings of the factory beside the store's, and the calls no role granted. */
function useRolesRead(factory: string | undefined) {
  const roles = useRolesOf(factory);
  const bindings = useBindingsOf(factory);
  const ungranted = useQuery(ungrantedQuery(factory));
  const rows = [...(ungranted.data ?? [])].sort(ungrantedOrder);
  const callsError = ungranted.error ?? roles.error ?? bindings.error;
  const callsWaiting = roles.waiting || bindings.waiting || ungranted.data === undefined;
  return {
    roles,
    bindings,
    rows,
    callsError,
    callsWaiting,
    state: callsError ? 'refused' : callsWaiting ? 'reading' : 'loaded',
  };
}

/**
 * What the page offers the viewer in `factory`, or for the whole store, asked of the api in one review once the roles and bindings are
 * read, and nothing before it answers: the roles they may bind, whether they may create one, and whether they may hand on what a binding
 * grants. The answers before stand while a write's new ones are read, so an action never goes and comes back.
 */
function useOffers(factory: string | null, read: ReturnType<typeof useRolesRead>, bindings: readonly HeldBinding[]) {
  const ready = !read.roles.waiting && !read.bindings.waiting && !read.roles.error && !read.bindings.error;
  const roles = ready ? rolesToBind(factory, read.roles.items) : [];
  const granted = ({ kind, name }: HeldBinding['roleRef']) =>
    read.roles.items.find((role) => role.kind === kind && role.name === name && (role.namespace ?? factory) === factory);
  const createAsk = (
    factory === null ? { verb: 'update', resource: 'clusterroles' } : { verb: 'update', resource: 'roles', namespace: factory }
  ) satisfies ResourceAttributes;
  const bindAsks = (role: HeldRole) => handOnAsksOf(factory, role.name, role);
  const holdAsks = (binding: HeldBinding) => handOnAsksOf(factory, binding.name, granted(binding.roleRef));
  const may = useQuery({
    ...mayQuery(ready ? [createAsk, ...roles.flatMap(bindAsks), ...bindings.flatMap(holdAsks)] : []),
    placeholderData: keepPreviousData,
  });
  const offered = (asks: readonly ResourceAttributes[]) =>
    ready && bindOffered(asks.map((ask) => (may.isError ? 'unread' : (may.data?.[mayKey(ask)]?.may ?? 'reading'))));
  return {
    roles: roles.filter((role) => offered(bindAsks(role))),
    mayCreate: offered([createAsk]),
    mayHandOn: (binding: HeldBinding) => offered(holdAsks(binding)),
  };
}

/** The bindings of the factory, or of the store, and the floating action that adds to them, each with what the viewer may do. */
function Access({
  factory,
  read,
  bindings,
}: {
  factory: string | null;
  read: ReturnType<typeof useRolesRead>;
  bindings: readonly HeldBinding[];
}) {
  const offers = useOffers(factory, read, bindings);
  const taken = read.roles.items.filter((role) => role.namespace === factory).map((role) => role.name);
  return (
    <>
      <RoleBindings bindings={bindings} mayHandOn={offers.mayHandOn} />
      <AddAccess factory={factory} roles={offers.roles} bindings={bindings} taken={taken} mayCreate={offers.mayCreate} />
    </>
  );
}

/**
 * Who may do what, and what was tried that nobody granted, at the store's level (`factory` none): the ClusterRoles and
 * ClusterRoleBindings and every call no role granted; at a factory's level: its Roles and RoleBindings beside the ClusterRoles its
 * bindings name, and the calls that reached it. Each rule shows the command word that serves it; each call no role
 * granted is offered as a rule to add (`UngrantedCalls`), a write of the person's own, since no agent may write one. At both
 * levels the page also binds a role, takes one back and creates one, each for a viewer who may (`Access`).
 */
export function RolesPage({ factory }: { factory?: string }) {
  const read = useRolesRead(factory);
  const listed = listedAt(factory, read.roles.items, read.bindings.items);
  return (
    <article data-roles-page={read.state} data-roles-factory={factory} className="flex w-full flex-col gap-10">
      <header className="flex flex-col gap-3">
        {factory !== undefined && <Trail levels={[...factoryLevel(factory), { name: 'Settings' }, { name: 'Roles' }]} />}
        <div className="flex flex-col gap-1">
          <Title size="large" component="h1" title="Only you write roles and bindings.">
            Roles
          </Title>
        </div>
      </header>
      <Section
        name="roles"
        word="Roles"
        count={listed.roles.length}
        tone="rest"
        error={read.roles.error}
        waiting={read.roles.waiting}
        label="Reading roles…"
      >
        <RoleRules roles={listed.roles} />
      </Section>
      <Section
        name="bindings"
        word="Bindings"
        count={listed.bindings.length}
        tone="rest"
        error={read.bindings.error}
        waiting={read.bindings.waiting}
        label="Reading bindings…"
      >
        <Access factory={factory ?? null} read={read} bindings={listed.bindings} />
      </Section>
      <Section
        name="ungranted"
        word="Noted calls"
        anchor="noted-calls"
        count={read.rows.length}
        tone={read.rows.length === 0 ? 'rest' : 'yours'}
        error={read.callsError}
        waiting={read.callsWaiting}
        label="Reading calls…"
      >
        <UngrantedCalls rows={read.rows} roles={read.roles.items} bindings={read.bindings.items} atStore={factory === undefined} />
      </Section>
    </article>
  );
}
