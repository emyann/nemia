/**
 * What a caller stands on in a factory when it approves a proposal (`Standing`, `contracts/proposal-approval.contract.ts`): what the roles
 * bound to it there grant of the proposal (`boundGrantsFor`, with each role's rules, judged by `approvalGranted`, `changesGranted` and
 * `escalationOf` over the Roles and RoleBindings it writes), and, for an agent, the rules for auto a user confirmed it over that factory's
 * proposals (`proposalRulesIn`). Read afresh at each approval and each pass.
 */
import { Effect, Option, Schema } from 'effect';
import { RULE_VOCABULARY, RoleBindingSpec, RoleSpec, type Proposal } from 'objects';
import type { Caller, ProposalFacts, ProposalRule } from '../../contracts/proposal-approval.contract.ts';
import { tried } from '../runtime-client.ts';
import { listInForce, proposalRulesIn } from '../auto/index.ts';
import { readConfirmed } from '../auto/auto.store.ts';
import { escalationOf, type GrantedRules } from '../role/escalation.ts';
import { builtinClusterRoles } from '../role/builtin.ts';
import { boundGrantsFor } from '../role/grant.verb.ts';
import { RoleDoor } from '../role/role.store.ts';
import { approvalGranted, changesGranted, subjectOf } from './approval.ts';

const roleSpecOf = Schema.decodeUnknownOption(RoleSpec);
const roleBindingSpecOf = Schema.decodeUnknownOption(RoleBindingSpec);

/**
 * What the Roles and RoleBindings `proposal` writes would grant in `factory`: a Role's own rules, and a binding's role's rules, the
 * role read from the proposal, else the store, else the built-in ClusterRoles.
 * @param factory The proposal's factory.
 * @param proposal The proposal as the store holds it.
 */
const grantedByProposal = (factory: string, proposal: Proposal) =>
  Effect.gen(function* () {
    const door = yield* RoleDoor;
    const objects = proposal.spec.objects;
    const granted: GrantedRules[] = [];
    for (const object of objects) {
      if (object.verb === 'delete' || object.spec === undefined) continue;
      if (object.kind === 'Role') {
        const spec = roleSpecOf(object.spec);
        if (Option.isSome(spec)) granted.push({ scope: factory, rules: spec.value.rules });
      } else if (object.kind === 'RoleBinding') {
        const spec = roleBindingSpecOf(object.spec);
        if (Option.isNone(spec)) continue;
        const { roleRef } = spec.value;
        const proposed = objects.find((one) => one.kind === 'Role' && one.metadata.name === roleRef.name && one.spec !== undefined);
        const fromProposal = roleRef.kind === 'Role' && proposed !== undefined ? roleSpecOf(proposed.spec) : Option.none();
        const built = builtinClusterRoles(new Date(0).toISOString()).find((role) => role.metadata.name === roleRef.name);
        const rules = Option.isSome(fromProposal)
          ? fromProposal.value.rules
          : roleRef.kind === 'Role'
            ? ((yield* door.roles.read(factory, roleRef.name))?.spec.rules ?? [])
            : (built?.spec.rules ?? (yield* door.clusterRoles.read(null, roleRef.name))?.spec.rules ?? []);
        granted.push({ scope: factory, rules });
      }
    }
    return granted;
  });

/**
 * `caller`'s standing for the proposal `facts`, in the store `home`: an agent's confirmed rules (a user approves under none). What its
 * roles grant is what the bindings that name it grant.
 * @param home The store's root.
 * @param caller The user or agent that approves.
 * @param facts The proposal as approval reads it, whose factory the standing is in.
 * @param proposal The proposal as the store holds it, whose Roles and RoleBindings the caller must hold every rule of.
 */
export const standingOf = (home: string, caller: Caller, facts: ProposalFacts, proposal: Proposal) =>
  Effect.gen(function* () {
    const factory = facts.factory;
    const bound = yield* boundGrantsFor(factory);
    const granted = yield* grantedByProposal(factory, proposal);
    const access = escalationOf(subjectOf(caller, factory), bound, granted).decision === 'within';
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
 * @param proposal The proposal as the store holds it.
 * @param waiting Whether it waits on an approval.
 */
export const factsOf = (proposal: Proposal, waiting: boolean) => ({
  factory: proposal.metadata.namespace ?? '',
  name: proposal.metadata.name,
  proposedBy: proposal.status.proposedBy.agent ?? proposal.status.proposedBy.user ?? null,
  waiting,
  changes: proposal.status.changes.map(({ resource, name, verb }) => ({ resource, name, verb: writtenAs(resource, verb) })),
  widens: proposal.status.widens,
});
