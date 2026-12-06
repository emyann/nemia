/**
 * What a caller other than the owner stands on in a factory when it approves a proposal (`Standing`,
 * `contracts/proposal-approval.contract.ts`): the factory's
 * level in force (`levelOfFactory`), what the roles bound to it there grant of the proposal (`boundGrantsFor`, with each role's rules,
 * judged by `approvalGranted` and `changesGranted`), and the
 * rules for auto the person confirmed it over that factory's proposals (`proposalRulesIn`). Read afresh at each approval and each pass.
 */
import { StoreRoot } from '../config/root.store.ts';
import { Effect } from 'effect';
import type { Proposal } from 'objects';
import type { Caller, ProposalFacts, ProposalRule } from '../../contracts/proposal-approval.contract.ts';
import { tried } from '../runtime-client.ts';
import { levelOfFactory } from '../level/levels.verb.ts';
import { listInForce, proposalRulesIn } from '../auto/index.ts';
import { readConfirmed } from '../auto/auto.store.ts';
import { boundGrantsFor } from '../role/grant.verb.ts';
import { approvalGranted, changesGranted } from './approval.ts';

/**
 * `caller`'s standing for the proposal `facts`, in the store `home`: none of its confirmed rules read where the owner's list does not read.
 * What its roles grant is what the bindings that name it grant.
 * @param home The store's root.
 * @param caller The user or agent that approves.
 * @param facts The proposal as approval reads it, whose factory the standing is in.
 */
export const standingOf = (home: string, caller: Caller, facts: ProposalFacts) =>
  Effect.gen(function* () {
    const factory = facts.factory;
    const level = yield* levelOfFactory(factory).pipe(Effect.provideService(StoreRoot, home));
    const bound = yield* boundGrantsFor(factory);
    const name = caller.kind === 'user' ? caller.name : caller.agent;
    const list = yield* tried(() => listInForce(readConfirmed(home, name)?.rules)).pipe(Effect.orElseSucceed(() => []));
    const rules: ProposalRule[] = proposalRulesIn(list, factory).map((r) => ({
      id: r.id,
      resources: r.resources,
      resourceNames: r.resourceNames,
      verbs: r.verbs,
      widens: r.widens,
      proposedBy: r.proposedBy,
    }));
    return { level, rules, roles: { approval: approvalGranted(caller, facts, bound), changes: changesGranted(caller, facts, bound) } };
  });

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
  changes: proposal.status.changes.map(({ resource, name, verb }) => ({ resource, name, verb })),
  widens: proposal.status.widens,
});
