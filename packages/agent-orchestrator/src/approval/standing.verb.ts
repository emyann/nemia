/**
 * What a caller stands on in a factory when it approves a proposal (`Standing`, `contracts/proposal-approval.contract.ts`): what the roles
 * bound to it there grant of the proposal (`boundGrantsFor`, with each role's rules, judged by `approvalGranted`, `changesGranted` and
 * `escalationOf` over the Roles and RoleBindings it writes), and, for an agent, the rules for auto a user confirmed it over that factory's
 * proposals (`proposalRulesIn`). Read afresh at each approval and each pass.
 */
import { Effect, Option, Schema } from 'effect';
import { RULE_VOCABULARY, RoleBindingSpec, RoleSpec } from 'objects';
import type { ProposalMade } from '../proposal/proposal.store.ts';
import type { Caller, ProposalFacts, ProposalRule } from '../../contracts/proposal-approval.contract.ts';
import { tried } from '../runtime-client.ts';
import { listInForce, proposalRulesIn } from '../auto/index.ts';
import { readConfirmed } from '../auto/auto.store.ts';
import { escalationOf, type GrantedRules } from '../role/index.ts';
import { boundGrantsFor, gatesHeldBy } from '../role/grant.verb.ts';
import { rulesOfRoleRef } from '../role/role-ref.store.ts';
import { RoleDoor } from '../role/role.store.ts';
import { approvalGranted, changesGranted, subjectOf } from './approval.ts';

const roleSpecOf = Schema.decodeUnknownOption(RoleSpec);
const roleBindingSpecOf = Schema.decodeUnknownOption(RoleBindingSpec);

/**
 * The rules the Role or ClusterRole a proposed binding names carries: the proposal's own Role of that name, else the one the store
 * resolves (`rulesOfRoleRef`); undefined where there is none.
 * @param factory The proposal's factory.
 * @param objects The objects the proposal writes.
 * @param roleRef The role the binding names.
 */
const rulesOfRef = (factory: string, objects: ProposalMade['spec']['objects'], roleRef: RoleBindingSpec['roleRef']) =>
  Effect.gen(function* () {
    const door = yield* RoleDoor;
    const proposed = objects.find((one) => one.kind === 'Role' && one.metadata.name === roleRef.name && one.spec !== undefined);
    const fromProposal = roleRef.kind === 'Role' && proposed !== undefined ? roleSpecOf(proposed.spec) : Option.none();
    if (Option.isSome(fromProposal)) return fromProposal.value.rules;
    return yield* rulesOfRoleRef(door, factory, roleRef);
  });

/**
 * What one proposed object asks its approver to hold in `factory`: a Role's own rules, a binding's role's rules, and with them, for a
 * removal too, the gates that name a role the object as it stands lets its holders answer (`gatesHeldBy`); nothing for any other kind;
 * `unresolved` where a binding names a role neither the proposal nor the store holds.
 * @param factory The proposal's factory.
 * @param objects The objects the proposal writes.
 * @param object The object.
 */
const grantedByObject = (factory: string, objects: ProposalMade['spec']['objects'], object: ProposalMade['spec']['objects'][number]) =>
  Effect.gen(function* () {
    if (object.kind !== 'Role' && object.kind !== 'RoleBinding') return { granted: [], unresolved: false };
    const taken = yield* gatesHeldBy(object.kind, factory, object.metadata.name);
    if (object.verb === 'delete' || object.spec === undefined) return { granted: taken, unresolved: false };
    if (object.kind === 'Role') {
      const spec = roleSpecOf(object.spec);
      return {
        granted: Option.isSome(spec) ? [{ scope: factory, rules: spec.value.rules } satisfies GrantedRules, ...taken] : taken,
        unresolved: false,
      };
    }
    const spec = roleBindingSpecOf(object.spec);
    if (Option.isNone(spec)) return { granted: taken, unresolved: false };
    const rules = yield* rulesOfRef(factory, objects, spec.value.roleRef);
    return rules === undefined
      ? { granted: [], unresolved: true }
      : { granted: [{ scope: factory, rules } satisfies GrantedRules, ...taken], unresolved: false };
  });

/**
 * What the Roles and RoleBindings `proposal` writes would grant in `factory`, and whether one binding names a role that is nowhere.
 * @param factory The proposal's factory.
 * @param proposal The proposal as the store holds it.
 */
const grantedByProposal = (factory: string, proposal: ProposalMade) =>
  Effect.map(
    Effect.forEach(proposal.spec.objects, (object) => grantedByObject(factory, proposal.spec.objects, object)),
    (each) => ({ granted: each.flatMap((one) => one.granted), unresolved: each.some((one) => one.unresolved) }),
  );

/**
 * `caller`'s standing for the proposal `facts`, in the store `home`: an agent's confirmed rules (a user approves under none). What its
 * roles grant is what the bindings that name it grant.
 * @param home The store's root.
 * @param caller The user or agent that approves.
 * @param facts The proposal as approval reads it, whose factory the standing is in.
 * @param proposal The proposal as the store holds it, or as it is made before it is written (it has no phase to read here), whose Roles and
 * RoleBindings the caller must hold every rule of.
 */
export const standingOf = (home: string, caller: Caller, facts: ProposalFacts, proposal: ProposalMade) =>
  Effect.gen(function* () {
    const factory = facts.factory;
    const bound = yield* boundGrantsFor(factory);
    const { granted, unresolved } = yield* grantedByProposal(factory, proposal);
    const access = !unresolved && escalationOf(subjectOf(caller, factory), bound, granted).decision === 'within';
    const list =
      caller.kind === 'user'
        ? []
        : yield* tried(() => listInForce(readConfirmed(home, caller.agent)?.rules)).pipe(Effect.orElseSucceed(() => []));
    const rules: ProposalRule[] = proposalRulesIn(list, factory).map((r) => ({
      id: r.id,
      resources: r.resources,
      resourceNames: r.resourceNames,
      verbs: r.verbs,
      widens: r.widens,
      proposedBy: r.proposedBy,
    }));
    return { rules, roles: { approval: approvalGranted(caller, facts, bound), changes: changesGranted(caller, facts, bound), access } };
  });

/**
 * The verb of the write a change is, as the api serves it: a create of a resource written by a PUT alone (a Role, a binding) is the
 * `update` its endpoint is, which is what a role grants.
 * @param resource The resource the change is of.
 * @param verb The change's verb.
 */
const writtenAs = (resource: string, verb: 'create' | 'update' | 'delete') => {
  const verbs = RULE_VOCABULARY.find((entry) => entry.resource === resource)?.verbs;
  return verb === 'create' && verbs !== undefined && !verbs.includes('create') && verbs.includes('update') ? 'update' : verb;
};

/**
 * A proposal as approval reads it, waiting or not as `waiting` says.
 * @param proposal The proposal as the store holds it, or as it is made before it is written.
 * @param waiting Whether it waits on an approval.
 */
export const factsOf = (proposal: ProposalMade, waiting: boolean) => ({
  factory: proposal.metadata.namespace ?? '',
  name: proposal.metadata.name,
  proposedBy: proposal.status.proposedBy.agent ?? proposal.status.proposedBy.user ?? null,
  waiting,
  changes: proposal.status.changes.map(({ resource, name, verb }) => ({ resource, name, verb: writtenAs(resource, verb) })),
  widens: proposal.status.widens,
});
