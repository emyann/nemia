/**
 * A card node's pass over one definition item of its list (a `Proposal`): a yes at the gate is the proposal's one approval. The pass
 * reads the proposal the item is filed under (`filedNameOf`) afresh, asks `gateProposalMove` (`contracts/gate-proposal.contract.ts`) what
 * to do, and makes only the proposal machinery's own moves through its door: files it as the producing step's agent (`proposalMade`),
 * approved in the same write by the gate approval's actor where the roles grant it (`approvalJudged`), so it is never said to wait;
 * approves one that waits (`proposalApproved`), or declines it. Nothing is filed or approved twice. What the machinery refuses is recorded
 * as the item's act, never thrown: a changed object is `stale`, a refused proposal `refused`, an approval the roles do not grant leaves it
 * `waiting` for the person.
 */
import { Effect } from 'effect';
import { DEFAULT_NAMESPACE, OWNER_USER, type Proposal, type ProposalAct, type ProposalPhase } from 'objects';
import type { Run } from '../record/record.ts';
import type { StepSpec } from '../step/step.ts';
import { gateProposalMove, proposalBodyOf, type ProposalItem } from '../changes/index.ts';
import type { ChangeChoice } from '../../contracts/change-choice.contract.ts';
import { filedNameOf } from '../filed-name/filed-name.ts';
import type { GateApprover } from '../gate-changes/gate-changes.ts';
import { producerCaller } from '../gate-changes/judged.verb.ts';
import { proposalMade } from '../propose/propose.verb.ts';
import { ProposalDoor } from '../proposal/proposal.store.ts';
import { approvalJudged, proposalApproved, proposalDeclined } from '../approval/decided.verb.ts';
import { OWNER, type ProposalCaller } from '../caller/index.ts';
import { AlreadyExists, Conflict, Forbidden, NotFound } from '../refusal/refusal.ts';
import { StoreRoot } from '../config/root.store.ts';

/** What the pass did with one definition item: its proposal's name where one is filed, the act, and the machinery's words where it
 * refused. */
export type ProposalDone = { item: string; proposal: string | null; act: ProposalAct; message?: string };

/** The caller an approval's actor is: a user by its name, an agent by its name in the run's factory, the owner where none is recorded. */
const approverCaller = (run: Run, actor: GateApprover['actor']) =>
  actor === undefined
    ? OWNER
    : actor.kind === 'user'
      ? ({ kind: 'user', name: actor.user ?? OWNER_USER, token: actor.token ?? null } satisfies ProposalCaller)
      : ({ kind: 'agent', agent: actor.agent ?? '', factory: run.factory ?? null } satisfies ProposalCaller);

const PHASE_ACTS = {
  declined: 'declined',
  stale: 'stale',
  dropped: 'refused',
  failed: 'refused',
  waiting: 'waiting',
} as const satisfies Partial<Record<ProposalPhase, ProposalAct>>;

/** The act a proposal the machine holds in `phase` stands as in the node's record. */
const actOfPhase = (phase: ProposalPhase) => (phase in PHASE_ACTS ? PHASE_ACTS[phase as keyof typeof PHASE_ACTS] : 'approved');

const doneOf = (item: ProposalItem, proposal: string | null, act: ProposalAct, message?: string) =>
  ({ item: item.name, proposal, act, ...(message === undefined ? {} : { message }) }) satisfies ProposalDone;

/**
 * Whether the definition item widens access as it stands now: its proposal's own judgement where one is filed, else the dry judgement
 * `proposalMade` gives it. An item the machinery refuses widens nothing, since nothing of it applies.
 * @param run The run.
 * @param steps The workflow's steps.
 * @param node The applying node.
 * @param producer The step that signed the list off.
 * @param item The definition item.
 */
export const itemWidens = Effect.fnUntraced(function* (
  run: Run,
  steps: readonly StepSpec[],
  node: StepSpec,
  producer: string,
  item: ProposalItem,
) {
  const factory = run.factory ?? DEFAULT_NAMESPACE;
  const filed = yield* Effect.orElseSucceed(
    (yield* ProposalDoor).proposals.read(factory, filedNameOf(run.id, node.name, item.name)),
    () => undefined,
  );
  if (filed !== undefined) return filed.status.widens === true;
  const made = yield* Effect.result(
    proposalMade(
      producerCaller(run, steps, producer),
      factory,
      proposalBodyOf(item),
      { home: yield* StoreRoot },
      false,
      filedNameOf(run.id, node.name, item.name),
    ),
  );
  return made._tag === 'Success' && made.success.status.widens === true;
});

/**
 * Files the item's proposal as the producing step's agent, approved by the gate approval's actor where its approval goes on, else waiting:
 * the proposal, or what the pass records instead.
 */
const filed = Effect.fnUntraced(function* (
  run: Run,
  steps: readonly StepSpec[],
  producer: string,
  item: ProposalItem,
  name: string,
  approver: GateApprover | undefined,
) {
  const factory = run.factory ?? DEFAULT_NAMESPACE;
  const door = (yield* ProposalDoor).proposals;
  const place = { home: yield* StoreRoot };
  const made = yield* Effect.result(proposalMade(producerCaller(run, steps, producer), factory, proposalBodyOf(item), place, false, name));
  if (made._tag === 'Failure') {
    const f = made.failure;
    const stale = f instanceof Conflict || f instanceof AlreadyExists || f instanceof NotFound;
    return { done: doneOf(item, null, stale ? 'stale' : 'refused', f.message) };
  }
  const judged = yield* Effect.result(approvalJudged(approverCaller(run, approver?.actor), made.success, true, place, approver?.decided));
  const created = yield* Effect.result(door.create(made.success, judged._tag === 'Success' ? judged.success : undefined));
  if (created._tag === 'Failure' && !(created.failure instanceof AlreadyExists))
    return { done: doneOf(item, null, 'refused', created.failure.message) };
  const current = created._tag === 'Success' ? created.success : yield* door.read(factory, name);
  if (current === undefined)
    return { done: doneOf(item, null, 'refused', `${name} could not be read after it was filed: the next pass tries again.`) };
  return { current };
});

/** Declines the filed, waiting proposal of an item the person declined. */
const declinedNow = Effect.fnUntraced(function* (item: ProposalItem, current: Proposal) {
  const declined = yield* Effect.result(proposalDeclined(OWNER, current));
  return declined._tag === 'Success'
    ? doneOf(item, current.metadata.name, 'declined')
    : doneOf(item, current.metadata.name, 'refused', declined.failure.message);
});

/**
 * Approves the filed proposal as the gate approval's actor, with whose decision that approval says it was; the tick's proposal pass
 * applies it, as it does any approved one.
 */
const moved = Effect.fnUntraced(function* (run: Run, item: ProposalItem, current: Proposal, approver: GateApprover | undefined) {
  const place = { home: yield* StoreRoot };
  const judged = yield* Effect.result(approvalJudged(approverCaller(run, approver?.actor), current, true, place, approver?.decided));
  if (judged._tag === 'Failure')
    return doneOf(item, current.metadata.name, judged.failure instanceof Forbidden ? 'waiting' : 'refused', judged.failure.message);
  const approved = yield* Effect.result(proposalApproved(current, judged.success));
  if (approved._tag === 'Failure') return doneOf(item, current.metadata.name, 'refused', approved.failure.message);
  return doneOf(item, current.metadata.name, actOfPhase(approved.success.status.phase));
});

/**
 * Carry out the gate's choice on one definition item.
 * @param run The run.
 * @param steps The workflow's steps.
 * @param node The applying node.
 * @param producer The step that signed the list off.
 * @param item The definition item.
 * @param choice What the answers say of it (`changesChosen`).
 * @param approver Who gave the gate's approval and whose decision they say it was, none where it records nobody.
 */
export const proposalAct = Effect.fnUntraced(function* (
  run: Run,
  steps: readonly StepSpec[],
  node: StepSpec,
  producer: string,
  item: ProposalItem,
  choice: ChangeChoice,
  approver: GateApprover | undefined,
) {
  const factory = run.factory ?? DEFAULT_NAMESPACE;
  const name = filedNameOf(run.id, node.name, item.name);
  const door = (yield* ProposalDoor).proposals;
  let current = yield* door.read(factory, name);
  const move = gateProposalMove(choice, current?.status.phase ?? null);
  if (move.kind === 'left') return doneOf(item, current === undefined ? null : name, 'unanswered');
  if (move.kind === 'declined') return doneOf(item, null, 'declined');
  if (move.kind === 'settled') return doneOf(item, name, actOfPhase(move.phase));
  if (move.kind === 'file') {
    const made = yield* filed(run, steps, producer, item, name, approver);
    if (made.done !== undefined) return made.done;
    current = made.current;
  }
  if (current === undefined) return doneOf(item, null, 'refused');
  const next = gateProposalMove(choice, current.status.phase);
  if (next.kind === 'move' && next.event === 'decline') return yield* declinedNow(item, current);
  if (next.kind === 'move') return yield* moved(run, item, current, approver);
  return doneOf(item, name, next.kind === 'settled' ? actOfPhase(next.phase) : 'unanswered');
});
