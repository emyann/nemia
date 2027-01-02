/**
 * What a caller's yes or no does to one proposal, short of applying it: the approval judged afresh over the caller's standing
 * (`approvalJudged`), the move to `approved` with who approved it (`proposalApproved`) and the move to `declined` (`proposalDeclined`),
 * each through the Proposal door, the one writer of a proposal's phase. Applying an approved proposal is `approve.verb.ts`'s, which reaches
 * the tick: a pass of the tick that must approve, as a gate's yes does, takes these alone.
 */
import { Effect } from 'effect';
import type { Decided, Proposal, ProposalStatus } from 'objects';
import { Forbidden, NotFound } from '../refusal/refusal.ts';
import { proposalApproval } from './approval.ts';
import type { ProposalPlace } from '../propose/current.verb.ts';
import type { ProposalCaller } from '../caller/index.ts';
import { ProposalDoor, type ProposalMade } from '../proposal/proposal.store.ts';
import { factsOf, standingOf } from './standing.verb.ts';

/**
 * The proposal `name` of `factory`, refused (`NotFound`) where none is.
 * @param factory The proposal's factory.
 * @param name The proposal's name.
 */
export const proposalAt = (factory: string, name: string) =>
  Effect.gen(function* () {
    const p = yield* (yield* ProposalDoor).proposals.read(factory, name);
    if (p === undefined)
      return yield* Effect.fail(
        new NotFound({
          details: { kind: 'Proposal', name },
          message: `${factory} has no proposal ${name}: list them with nemia get proposals -n ${factory}.`,
        }),
      );
    return p;
  });

/**
 * Whether `caller`'s approval of `proposal` goes on, judged afresh by `proposalApproval` over the caller's standing, and who approves it
 * and by what authority: what `approvedBy` records. A proposal not yet written has no phase, so `waiting` says whether it waits. Refused
 * (`Forbidden`, with the verdict's reason) where the approval does not go on. Writes nothing.
 * @param caller Who approves.
 * @param proposal The proposal as the store holds it, or as it is made before it is written.
 * @param waiting Whether the proposal waits on an approval.
 * @param place Where the caller's standing is read.
 * @param decided Whose decision it was, as the caller says; undefined where they do not.
 */
export const approvalJudged = Effect.fn('approvalJudged')(function* (
  caller: ProposalCaller,
  proposal: ProposalMade,
  waiting: boolean,
  place: ProposalPlace,
  decided?: Decided,
) {
  const factory = proposal.metadata.namespace ?? '';
  const name = proposal.metadata.name;
  const facts = factsOf(proposal, waiting);
  const standing = yield* standingOf(place.home, caller, facts, proposal);
  const verdict = proposalApproval(caller, facts, standing);
  if (verdict.kind === 'refused')
    return yield* Effect.fail(
      new Forbidden({
        details: { kind: 'Proposal', name, causes: [{ reason: verdict.reason }] },
        message:
          verdict.reason === 'Ungranted'
            ? `${name} is not approved by this caller (ungranted): its roles must grant create on proposals/approve and each change the proposal makes. Bind it a role that does, written with nemia apply -f or on the board's Roles page, or ask a user who holds them to approve it: nemia proposals approve ${name} -n ${factory}.`
            : verdict.reason === 'Escalates'
              ? `${name} is not approved by this caller (escalates): it writes a Role or a RoleBinding that grants a rule this caller does not hold. Bind it the roles that grant those rules, or ask a user who holds them to approve it: nemia proposals approve ${name} -n ${factory}.`
              : `${name} is not approved by this caller (${verdict.reason}): a user who holds the roles approves it, nemia proposals approve ${name} -n ${factory}, or the board.`,
      }),
    );
  const at = new Date().toISOString();
  const whose = decided === undefined ? {} : { decided };
  return verdict.by === 'person'
    ? { by: 'person' as const, user: caller.kind === 'user' ? caller.name : '', at, ...whose }
    : {
        by: 'rule' as const,
        ...(caller.kind === 'agent' ? { agent: caller.agent } : { user: caller.name }),
        rule: verdict.rule,
        at,
        ...whose,
      };
});

/**
 * The proposal `proposal`, as the store holds it, written `approved` with `approvedBy`: the move alone, not yet applied.
 * @param proposal The proposal in the store, in a phase that takes an approval.
 * @param approvedBy Who approved it and by what authority (`approvalJudged`).
 */
export const proposalApproved = Effect.fn('proposalApproved')(function* (
  proposal: Proposal,
  approvedBy: NonNullable<ProposalStatus['approvedBy']>,
) {
  const { message: _was, ...status } = proposal.status;
  const { phase: _phase, applyingBy: _claim, ...kept } = status;
  return yield* (yield* ProposalDoor).proposals.move(proposal, 'approve', { ...kept, approvedBy });
});

/**
 * The proposal `proposal`, as the store holds it, written `declined`, recording who declined it, when, and why where they said.
 * @param caller Who declines: the user's name, or the agent's, is recorded.
 * @param proposal The proposal in the store, waiting or approved.
 * @param message Why, in their words, kept trimmed; none where they gave none.
 * @param decided Whose decision it was, as the caller says; undefined where they do not.
 */
export const proposalDeclined = Effect.fn('proposalDeclined')(function* (
  caller: ProposalCaller,
  proposal: Proposal,
  message?: string,
  decided?: Decided,
) {
  const { phase: _phase, applyingBy: _claim, ...kept } = proposal.status;
  const words = message?.trim() ?? '';
  const declinedBy = {
    ...(caller.kind === 'agent' ? { agent: caller.agent } : { user: caller.name }),
    at: new Date().toISOString(),
    ...(words === '' ? {} : { message: words }),
    ...(decided === undefined ? {} : { decided }),
  };
  return yield* (yield* ProposalDoor).proposals.move(proposal, 'decline', { ...kept, declinedBy, message: 'it was declined.' });
});
