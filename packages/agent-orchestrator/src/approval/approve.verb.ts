/**
 * The programs over a factory's proposals a caller asks of the api: list and read them; approve one (`approveProgram`), the caller's
 * standing read afresh and judged by `proposalApproval` — a user's outright where its roles grant it and every change and it holds every
 * rule the proposal grants, an agent's under a confirmed rule, never its own agent's — then applied at once where it is due
 * (`applyProgram`); decline one, judged by the api's roles, recording its caller (`declineProgram`).
 * Each takes its caller explicitly and the store's
 * place; a refusal by who calls is `Forbidden`.
 */
import { Effect } from 'effect';
import { PROPOSAL_OFFERS, PROPOSAL_PHASES, type Proposal, type ProposalStatus } from 'objects';
import { Invalid } from '../refusal/refusal.ts';
import { phaseTakes, proposalPhaseSelector } from '../proposal/index.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { RunId } from '../record/record.model.ts';
import { approvalJudged, proposalAt, proposalApproved, proposalDeclined } from './decided.verb.ts';
import { applyProgram, type RunStateOf } from '../apply/apply.verb.ts';
import type { ProposalPlace } from '../propose/current.verb.ts';
import type { ProposalCaller } from '../caller/index.ts';
import { ProposalDoor } from '../proposal/proposal.store.ts';
import { proposalsCounted } from './lines.verb.ts';

/** The selector `fieldSelector` spells, none where it is empty; `Invalid` naming the forms it takes where it spells none. */
const selectorOf = (fieldSelector: string | undefined) => {
  const selector = fieldSelector === undefined || fieldSelector === '' ? undefined : proposalPhaseSelector(fieldSelector);
  return selector === null
    ? Effect.fail(
        new Invalid({
          details: { kind: 'Proposal', causes: [{ reason: 'FieldValueInvalid', field: 'query.fieldSelector' }] },
          message: `fieldSelector ${fieldSelector} is none a proposal list takes: give status.phase=<phase> (or ==, !=), a phase being one of ${PROPOSAL_PHASES.join(', ')}, or an empty one for every proposal`,
        }),
      )
    : Effect.succeed(selector);
};

/**
 * The proposals of `factory`, by name, that `fieldSelector` keeps: every one where it is empty or none, else those in the phase it asks
 * (`proposalPhaseSelector`, `phaseTakes`); `Invalid` naming the forms it takes where it spells none, before a proposal is read.
 * @param factory The factory whose proposals are listed.
 * @param fieldSelector The phase the list keeps; every proposal where it is empty or none.
 */
export const proposalsList = Effect.fn('proposalsList')(function* (factory: string, fieldSelector?: string) {
  const selector = yield* selectorOf(fieldSelector);
  const proposals = yield* (yield* ProposalDoor).proposals.list(factory);
  return selector === undefined ? proposals : proposals.filter((p) => phaseTakes(selector, p.status.phase));
});

/**
 * The proposals of `factory` as `proposalsList` answers them, and the revision of the keyspace they were read at, as a list's
 * `resourceVersion` says it: read in one transaction, so the revision is at least each item's.
 * @param factory The factory whose proposals are listed.
 * @param fieldSelector The phase the list keeps, as `?fieldSelector=status.phase…` spells it; every proposal where it is empty or none.
 * @param place Where the definitions are read, to count each proposal's lines against them (`proposalsCounted`).
 */
export const proposalsListed = Effect.fn('proposalsListed')(function* (
  factory: string,
  fieldSelector: string | undefined,
  place: ProposalPlace,
) {
  const selector = yield* selectorOf(fieldSelector);
  const { items, revision } = yield* (yield* ProposalDoor).proposals.listed(factory);
  const kept = selector === undefined ? items : items.filter((p) => phaseTakes(selector, p.status.phase));
  return {
    items: yield* proposalsCounted(place, factory, kept),
    resourceVersion: String(revision),
  };
});

/** The proposal `name` of `factory`; `NotFound` where none is. */
export const proposalGet = Effect.fn('proposalGet')(function* (factory: string, name: string) {
  return yield* proposalAt(factory, name);
});

/**
 * A run's state as its record says it, between passes: `cancelled` once called off, `gone` where the store holds it no more, and unread
 * otherwise — so a run-end proposal approved now waits for the pass that judges its run (`pass.verb.ts`).
 * @param run The run's id.
 */
const recordedRunState: RunStateOf = (run) =>
  Effect.gen(function* () {
    const read = yield* Effect.result((yield* RunDoor).runs.read(RunId.read(run)));
    if (read._tag === 'Success') return read.success.cancelledAt === undefined ? undefined : 'cancelled';
    if (read.failure._tag === 'NotFound') return 'gone';
    return yield* Effect.fail(read.failure);
  });

/**
 * The proposal `name` of `factory` approved by `caller`, written `approved` with who approved it, then applied where it is due: what it
 * is after. Refused (`Forbidden`, with `proposalApproval`'s reason) where the caller's approval does not go on (`approvalJudged`).
 */
export const approveProgram = Effect.fn('approveProgram')(function* (
  caller: ProposalCaller,
  factory: string,
  name: string,
  place: ProposalPlace,
) {
  const proposal = yield* proposalAt(factory, name);
  const approvedBy = yield* approvalJudged(caller, proposal, PROPOSAL_OFFERS[proposal.status.phase].approve, place);
  return yield* approvedApplied(proposal, approvedBy, place);
});

/**
 * The proposal `proposal`, as the store holds it, written `approved` with `approvedBy`, then applied where it is due: what it is after.
 * @param proposal The proposal in the store, in a phase that takes an approval.
 * @param approvedBy Who approved it and by what authority (`approvalJudged`).
 * @param place Where the definitions are written.
 */
export const approvedApplied = Effect.fn('approvedApplied')(function* (
  proposal: Proposal,
  approvedBy: NonNullable<ProposalStatus['approvedBy']>,
  place: ProposalPlace,
) {
  const factory = proposal.metadata.namespace ?? '';
  const name = proposal.metadata.name;
  yield* proposalApproved(proposal, approvedBy);
  return (yield* applyProgram(factory, name, place, recordedRunState)) ?? (yield* proposalAt(factory, name));
});

/**
 * The proposal `name` of `factory` declined, written `declined`: what it is after. Refused `Conflict` for a proposal no longer waiting or
 * approved, with who declined it and when as `declinedBy`. Who may decline is the api's role gate (`create` on `proposals/decline`).
 * @param caller Who declines: the user's name, or the agent's, is recorded.
 * @param factory The proposal's factory.
 * @param name The proposal's name.
 */
export const declineProgram = Effect.fn('declineProgram')(function* (caller: ProposalCaller, factory: string, name: string) {
  return yield* proposalDeclined(caller, yield* proposalAt(factory, name));
});
