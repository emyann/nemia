/**
 * The programs over a factory's delegations a caller asks of the api: list and read them as objects' `Delegation`; write one whole and
 * remove one, the person's alone (`Forbidden`, `person-only`, for an agent's session). A delegation is named by its agent, in its
 * factory's namespace; none is written by default, so an agent with none approves nothing.
 */
import { Effect } from 'effect';
import { API_VERSION, PERSON_APPROVED_RESOURCES, PROPOSABLE_KINDS, RESOURCE_PLURALS, type Delegation, type DelegationWrite } from 'objects';
import { Forbidden, Invalid, Missing } from '../refusal/refusal.ts';
import type { ProposalCaller } from '../caller/index.ts';
import { StoreRoot } from '../config/root.store.ts';
import { atRevisions, type AtRevisions } from '../object/listed.verb.ts';
import { DelegationDoor, type DelegationRecord } from './delegation.store.ts';

/**
 * A delegation as the object served: its agent's name in its factory's namespace, its grants, and when it was written.
 * @param record The delegation as the store holds it: its factory, its agent, when it was written and its grants.
 * @param at The revisions of the Delegation kind.
 */
const delegationObject = (record: DelegationRecord, at: AtRevisions) =>
  ({
    apiVersion: API_VERSION,
    kind: 'Delegation',
    metadata: {
      name: record.agent,
      namespace: record.factory,
      creationTimestamp: record.since,
      resourceVersion: at.stamp(record.factory, record.agent),
    },
    spec: record.spec,
  }) satisfies Delegation;

/** The refusal of an agent's session writing a delegation. */
const personOnly = (factory: string, agent: string) =>
  new Forbidden({
    reason: 'person-only',
    message: `the person writes what an agent may approve, never an agent: ask them to write ${agent}'s delegation in ${factory}.`,
  });

/** The delegations of `factory`, by agent. */
export const delegationsList = Effect.fn('delegationsList')(function* (factory: string) {
  const at = yield* atRevisions('Delegation', yield* StoreRoot);
  return (yield* (yield* DelegationDoor).delegations.list(factory)).map((record) => delegationObject(record, at));
});

/** `agent`'s delegation in `factory`; `Missing` where the person wrote none. */
export const delegationGet = Effect.fn('delegationGet')(function* (factory: string, agent: string) {
  const record = yield* (yield* DelegationDoor).delegations.read(factory, agent);
  if (record === undefined)
    return yield* Effect.fail(
      new Missing({
        message: `${agent} has no delegation in ${factory}, so it approves nothing: write one with a PUT of /api/namespaces/${factory}/delegations/${agent}.`,
      }),
    );
  return delegationObject(record, yield* atRevisions('Delegation', yield* StoreRoot));
});

/**
 * The resources a delegation may grant: the plural of each kind a proposal carries (`workflows`, `agents`, …), but the roles and role
 * bindings, which grant access and which only the person approves, so a delegation of them would grant nothing.
 */
const DELEGABLE: readonly string[] = PROPOSABLE_KINDS.map((kind) => RESOURCE_PLURALS[kind]).filter(
  (resource) => !PERSON_APPROVED_RESOURCES.some((person) => person === resource),
);

/**
 * The resources of `spec` no proposal changes, refused where the delegation is written. Kubernetes' PolicyRule reads `*` as every
 * resource; a delegation names each resource it grants, so `*` is refused here as a typo is, rather than kept and granting nothing.
 */
const undelegable = (spec: DelegationWrite) =>
  [...new Set(spec.rules.flatMap((rule) => rule.resources))].filter((resource) => !DELEGABLE.includes(resource));

/** `agent`'s delegation in `factory` written whole by `caller`, the person: the object written. */
export const delegationPut = Effect.fn('delegationPut')(function* (
  caller: ProposalCaller,
  factory: string,
  agent: string,
  spec: DelegationWrite,
) {
  if (caller.kind !== 'person') return yield* Effect.fail(personOnly(factory, agent));
  const unknown = undelegable(spec);
  if (unknown.length > 0)
    return yield* Effect.fail(
      new Invalid({
        message: `a delegation grants only what an agent may approve of a proposal, ${DELEGABLE.join(', ')}, each by name (roles and role bindings are approved by the person alone); ${unknown.join(', ')} is none of them: name the resources it grants, and write it again. Nothing was written.`,
      }),
    );
  const record = { factory, agent, since: new Date().toISOString(), spec };
  const written = yield* (yield* DelegationDoor).delegations.write(record);
  return delegationObject(written, yield* atRevisions('Delegation', yield* StoreRoot));
});

/** `agent`'s delegation in `factory` removed by `caller`, the person: whether one was there. */
export const delegationRemove = Effect.fn('delegationRemove')(function* (caller: ProposalCaller, factory: string, agent: string) {
  if (caller.kind !== 'person') return yield* Effect.fail(personOnly(factory, agent));
  return yield* (yield* DelegationDoor).delegations.remove(factory, agent);
});
