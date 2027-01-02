/**
 * What a caller stands on in a factory when it approves a proposal (`Standing`, `contracts/proposal-approval.contract.ts`): what the roles
 * bound to it there grant of the proposal (`recordedGrantsFor`, with each role's rules, judged by `approvalGranted` and `changesGranted`
 * as they stand now, and by `escalationUntil` over each Role and RoleBinding it writes, until the ends it gives), and, for an agent, the
 * rules for auto a user confirmed it over that factory's proposals (`proposalRulesIn`); and which of the approvals `admin` does not give
 * it holds (`kept`), each as a gate that names its role would take its answer. Read afresh at each approval and each pass.
 */
import { Clock, Effect, Option, Schema } from 'effect';
import { RULE_VOCABULARY, RoleBindingSpec, RoleSpec } from 'objects';
import type { ProposalMade } from '../proposal/proposal.store.ts';
import type { Caller, ProposalFacts, ProposalRule } from '../../contracts/proposal-approval.contract.ts';
import type { BoundGrant } from '../../contracts/role-grant.contract.ts';
import { tried } from '../runtime-client.ts';
import { listInForce, proposalRulesIn } from '../auto/index.ts';
import { readConfirmed } from '../auto/auto.store.ts';
import { endsWritten, gateAnswerOf, type GrantedRules, type KeptRole } from '../role/index.ts';
import { escalationUntil, gatesHeldBy, grantsAt, recordedGrantsFor } from '../role/grant.verb.ts';
import { rulesOfRoleRef } from '../role/role-ref.store.ts';
import { RoleDoor } from '../role/role.store.ts';
import { filedFactory } from '../factory/door/factories.store.ts';
import { settingsInstruct, type SettingsSent } from '../factory/settings/judged.verb.ts';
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

/** Rules an approver must hold, and until when: the end of each hold given, none where it is what the object as it stands gives. */
type Asked = { readonly granted: readonly GrantedRules[]; readonly ends: readonly (number | null)[] };

/**
 * What one proposed object asks its approver to hold in `factory`: a Role's own rules, with no end, a binding's role's rules, until each
 * end it gives, and with them, for a removal too, the gates that name a role the object as it stands lets its holders answer
 * (`gatesHeldBy`); nothing for any other kind; undefined where a binding names a role neither the proposal nor the store holds.
 * @param factory The proposal's factory.
 * @param objects The objects the proposal writes.
 * @param object The object.
 */
const askedByObject = (factory: string, objects: ProposalMade['spec']['objects'], object: ProposalMade['spec']['objects'][number]) =>
  Effect.gen(function* () {
    if (object.kind !== 'Role' && object.kind !== 'RoleBinding') return [];
    const taken: Asked = { granted: yield* gatesHeldBy(object.kind, factory, object.metadata.name), ends: [] };
    if (object.verb === 'delete' || object.spec === undefined) return [taken];
    if (object.kind === 'Role') {
      const spec = roleSpecOf(object.spec);
      return Option.isSome(spec)
        ? [{ granted: [{ scope: factory, rules: spec.value.rules }], ends: [null] } satisfies Asked, taken]
        : [taken];
    }
    const spec = roleBindingSpecOf(object.spec);
    if (Option.isNone(spec)) return [taken];
    const rules = yield* rulesOfRef(factory, objects, spec.value.roleRef);
    if (rules === undefined) return undefined;
    const standing = yield* (yield* RoleDoor).bindings.read(factory, object.metadata.name);
    return [{ granted: [{ scope: factory, rules }], ends: endsWritten(standing?.spec, spec.value) } satisfies Asked, taken];
  });

/**
 * Whether `caller` holds what each Role and RoleBinding `proposal` writes in `factory` would grant, for as long as it gives it; never
 * where one binding names a role that is nowhere.
 * @param factory The proposal's factory.
 * @param caller The user or agent that approves.
 * @param proposal The proposal as the store holds it.
 * @param recorded The factory's bindings as recorded.
 */
const accessHeld = (factory: string, caller: Caller, proposal: ProposalMade, recorded: readonly BoundGrant[]) =>
  Effect.gen(function* () {
    for (const object of proposal.spec.objects) {
      const asked = yield* askedByObject(factory, proposal.spec.objects, object);
      if (asked === undefined) return false;
      for (const { granted, ends } of asked)
        if ((yield* escalationUntil(subjectOf(caller, factory), recorded, granted, ends)).decision === 'escalates') return false;
    }
    return true;
  });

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
    const recorded = yield* recordedGrantsFor(factory);
    const bound = grantsAt(recorded, yield* Clock.currentTimeMillis);
    const access = yield* accessHeld(factory, caller, proposal, recorded);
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
    const holds = (role: KeptRole) => gateAnswerOf(role, factory, subjectOf(caller, factory), bound) === 'taken';
    const kept = { own: holds('own-proposals'), wider: holds('wider-access'), instruction: holds('factory-instruction') };
    return {
      rules,
      kept,
      roles: { approval: approvalGranted(caller, facts, bound), changes: changesGranted(caller, facts, bound), access },
    };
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

/** Whether an agent or a user made a proposal, null for one made before users that names neither. */
const proposerOf = ({ agent, user }: ProposalMade['status']['proposedBy']) =>
  agent !== undefined ? ('agent' as const) : user !== undefined ? ('user' as const) : null;

/**
 * Whether `object` of a proposal writes the factory's instruction: a Factory whose spec carries one.
 * @param object The object the proposal writes.
 */
export const writesInstruction = (object: ProposalMade['spec']['objects'][number]) =>
  object.kind === 'Factory' && (object.spec as { readonly instruction?: unknown } | undefined)?.instruction !== undefined;

/**
 * Whether `object` of a proposal writes settings of the Factory, which its template may write the instruction from.
 * @param object The object the proposal writes.
 */
export const writesSettings = (object: ProposalMade['spec']['objects'][number]) =>
  object.kind === 'Factory' && settingsOf(object) !== undefined;

/** The settings `object`, a Factory, names, undefined for none. */
const settingsOf = (object: ProposalMade['spec']['objects'][number]) =>
  (object.spec as { readonly settings?: SettingsSent } | undefined)?.settings;

/**
 * A proposal as approval reads it, waiting or not as `waiting` says.
 * @param proposal The proposal as the store holds it, or as it is made before it is written.
 * @param waiting Whether it waits on an approval.
 */
const factsOf = (proposal: ProposalMade, waiting: boolean) => ({
  factory: proposal.metadata.namespace ?? '',
  name: proposal.metadata.name,
  proposedBy: proposal.status.proposedBy.agent ?? proposal.status.proposedBy.user ?? null,
  proposer: proposerOf(proposal.status.proposedBy),
  waiting,
  changes: proposal.status.changes.map(({ resource, name, verb }) => ({ resource, name, verb: writtenAs(resource, verb) })),
  widens: proposal.status.widens,
  instructs: proposal.spec.objects.some(writesInstruction),
});

/**
 * `factsOf` as `caller`'s approval is judged: for a user, a proposal that changes a setting the factory's instruction is written from
 * writes the instruction too, read over the settings the factory holds now (`settingsInstruct`). An agent is judged by its rules, which
 * ask nothing of it.
 * @param home The store's root.
 * @param caller The user or agent that approves.
 * @param proposal The proposal as the store holds it, or as it is made before it is written.
 * @param waiting Whether it waits on an approval.
 */
export const factsFor = Effect.fnUntraced(function* (home: string, caller: Caller, proposal: ProposalMade, waiting: boolean) {
  const facts = factsOf(proposal, waiting);
  const object = proposal.spec.objects.find(writesSettings);
  const settings = object && settingsOf(object);
  if (facts.instructs || caller.kind !== 'user' || settings === undefined) return facts;
  const factory = yield* filedFactory(facts.factory, 'upgrade').pipe(Effect.orElseSucceed(() => undefined));
  if (factory === undefined) return facts;
  return { ...facts, instructs: yield* settingsInstruct(home, factory, settings) };
});
