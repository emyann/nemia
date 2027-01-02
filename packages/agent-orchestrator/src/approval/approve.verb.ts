/**
 * The programs over a factory's proposals a caller asks of the api: list and read them; approve one (`approveProgram`), the caller's
 * standing read afresh and judged by `proposalApproval` — a user's outright where its roles grant it and every change, it holds every
 * rule the proposal grants and the role each kept approval asks (`keptLacking`), an agent's under a confirmed rule, never its own
 * agent's — then applied at once where it is due (`applyProgram`);
 * decline one, judged by the api's roles, recording its caller (`declineProgram`).
 * Each takes its caller explicitly and the store's
 * place; a refusal by who calls is `Forbidden`.
 */
import { decidedInvalid } from '../caller/index.ts';
import { Effect } from 'effect';
import { type Decided, PROPOSAL_OFFERS, PROPOSAL_PHASES, type Proposal, type ProposedObject } from 'objects';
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

/** What stands in place of a removed home file's text for a caller that may not approve the proposal that removed it. */
const WITHHELD = '(kept back: it may hold a secret, and only who may approve this proposal reads it)\n';

/** `kept`, an object a proposal replaced, with the text of each home file it holds kept back. */
const filesWithheld = (kept: ProposedObject) => {
  const spec = (kept.spec ?? {}) as { readonly homeFiles?: Readonly<Record<string, unknown>> };
  if (kept.kind !== 'Factory' || spec.homeFiles === undefined) return kept;
  return { ...kept, spec: { ...spec, homeFiles: Object.fromEntries(Object.keys(spec.homeFiles).map((file) => [file, WITHHELD])) } };
};

/**
 * The proposal `name` of `factory` as `caller` reads it: the text it kept of the home files it removed goes only to one that could
 * approve it (`approvalJudged`), since such a file may hold a secret, and to any other reads as kept back. `NotFound` where none is.
 * @param caller Who reads it.
 * @param factory The factory the proposal is in.
 * @param name The proposal's name.
 * @param place Where the caller's standing is read.
 */
export const proposalGet = Effect.fn('proposalGet')(function* (
  caller: ProposalCaller,
  factory: string,
  name: string,
  place: ProposalPlace,
) {
  const proposal = yield* proposalAt(factory, name);
  const { before } = proposal.status;
  const withheld = before?.map(filesWithheld);
  if (before === undefined || withheld === undefined || before.every((kept, at) => kept === withheld[at])) return proposal;
  const may = yield* Effect.result(approvalJudged(caller, proposal, true, place));
  if (may._tag === 'Success') return proposal;
  if (may.failure._tag !== 'Forbidden') return yield* Effect.fail(may.failure);
  return { ...proposal, status: { ...proposal.status, before: withheld } } satisfies Proposal;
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
 * is after. Refused (`Forbidden`, with `proposalApproval`'s reason) where the caller's approval does not go on (`approvalJudged`), and
 * `Invalid` for a `decided` it cannot carry (`decidedInvalid`).
 * @param caller Who approves.
 * @param factory The proposal's factory.
 * @param name The proposal's name.
 * @param place Where the caller's standing is read and the definitions are written.
 * @param decided Whose decision it was, as the caller says; undefined where they do not.
 */
export const approveProgram = Effect.fn('approveProgram')(function* (
  caller: ProposalCaller,
  factory: string,
  name: string,
  place: ProposalPlace,
  decided?: Decided,
) {
  const unfit = decidedInvalid({ kind: 'Proposal', name }, true, caller, decided);
  if (unfit) return yield* unfit;
  const proposal = yield* proposalAt(factory, name);
  const approvedBy = yield* approvalJudged(caller, proposal, PROPOSAL_OFFERS[proposal.status.phase].approve, place, decided);
  return yield* appliedWhereDue(yield* proposalApproved(proposal, approvedBy), place);
});

/**
 * The approved proposal `proposal`, as the store holds it, applied where it is due: what it is after.
 * @param proposal The proposal in the store, approved.
 * @param place Where the definitions are written.
 */
export const appliedWhereDue = Effect.fn('appliedWhereDue')(function* (proposal: Proposal, place: ProposalPlace) {
  const factory = proposal.metadata.namespace ?? '';
  const name = proposal.metadata.name;
  return (yield* applyProgram(factory, name, place, recordedRunState)) ?? (yield* proposalAt(factory, name));
});

/**
 * The proposal `name` of `factory` declined, written `declined`: what it is after. Refused `Conflict` for a proposal no longer waiting or
 * approved, with who declined it, when, and why where they said as `declinedBy`. Who may decline is the api's role gate (`create` on
 * `proposals/decline`).
 * @param caller Who declines: the user's name, or the agent's, is recorded.
 * @param factory The proposal's factory.
 * @param name The proposal's name.
 * @param message Why, in their words; none where they gave none.
 * @param decided Whose decision it was, as the caller says; undefined where they do not.
 */
export const declineProgram = Effect.fn('declineProgram')(function* (
  caller: ProposalCaller,
  factory: string,
  name: string,
  message?: string,
  decided?: Decided,
) {
  const unfit = decidedInvalid({ kind: 'Proposal', name }, true, caller, decided);
  if (unfit) return yield* unfit;
  return yield* proposalDeclined(caller, yield* proposalAt(factory, name), message, decided);
});
