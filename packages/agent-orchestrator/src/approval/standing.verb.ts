/**
 * What an agent stands on in a factory when it approves a proposal (`Standing`, `contracts/proposal-approval.contract.ts`): the factory's
 * level in force (`levelOfFactory`), what the roles bound to it there grant of the proposal (`boundGrantsFor`, with each role's rules,
 * judged by `approvalGranted` and `changesGranted`), and the
 * rules for auto the person confirmed it over that factory's proposals (`proposalRulesIn`). Read afresh at each approval and each pass.
 */
import { StoreRoot } from '../config/root.store.ts';
import { Effect } from 'effect';
import type { Proposal, RoleRef } from 'objects';
import type { ProposalFacts, ProposalRule } from '../../contracts/proposal-approval.contract.ts';
import { tried } from '../runtime-client.ts';
import { levelOfFactory } from '../level/levels.verb.ts';
import { listInForce, proposalRulesIn } from '../auto/index.ts';
import { readConfirmed } from '../auto/auto.store.ts';
import { boundGrantsFor, tokenGrantsFor } from '../role/grant.verb.ts';
import { approvalGranted, changesGranted } from './approval.ts';

/** A standing token an agent approves with: its name, the factory it is bound to (null: store-wide) and the roles it holds. */
export type StandingToken = { readonly name: string; readonly factory: string | null; readonly roles: readonly RoleRef[] };

/**
 * `agent`'s standing for the proposal `facts`, in the store `home`: none of its confirmed rules read where the person's list does not read.
 * Under a standing token, what its roles grant is the token's own (`tokenGrantsFor`), never the bindings that name the agent.
 * @param home The store's root.
 * @param agent The agent's name.
 * @param facts The proposal as approval reads it, whose factory the standing is in.
 * @param token The standing token the agent approves with, undefined where it approves as a session.
 */
export const standingOf = (home: string, agent: string, facts: ProposalFacts, token?: StandingToken) =>
  Effect.gen(function* () {
    const factory = facts.factory;
    const level = yield* levelOfFactory(factory).pipe(Effect.provideService(StoreRoot, home));
    const bound = yield* token === undefined ? boundGrantsFor(factory) : tokenGrantsFor(factory, { ...token, agent });
    const list = yield* tried(() => listInForce(readConfirmed(home, agent)?.rules)).pipe(Effect.orElseSucceed(() => []));
    const rules: ProposalRule[] = proposalRulesIn(list, factory).map((r) => ({
      id: r.id,
      resources: r.resources,
      resourceNames: r.resourceNames,
      verbs: r.verbs,
      widens: r.widens,
      proposedBy: r.proposedBy,
    }));
    const caller = { kind: 'agent', agent, factory } as const;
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
  proposedBy: proposal.status.proposedBy.agent ?? null,
  waiting,
  changes: proposal.status.changes.map(({ resource, name, verb }) => ({ resource, name, verb })),
  widens: proposal.status.widens,
});
