/**
 * A card node's pass over one definition item of its list (a `Proposal`): a yes at the gate is the proposal's one approval. The pass
 * reads the proposal named `<run>-<node>-<item>` afresh, asks `gateProposalMove` (`contracts/gate-proposal.contract.ts`) what to do, and
 * makes only the proposal machinery's own moves through its door: files it as the producing step's agent (`proposalMade`), approves it as
 * the gate approval's actor (`approvalJudged`, `approvedApplied`), or declines a waiting one. A pass that died between filing and
 * approving approves on the next; nothing is filed or approved twice. What the machinery refuses is recorded as the item's act, never
 * thrown: a changed object is `stale`, a refused proposal `refused`, an approval the roles do not grant leaves it `waiting` for the person.
 */
import { Effect } from 'effect';
import { DEFAULT_NAMESPACE, OWNER_USER, type Actor, type ProposalAct, type ProposalPhase } from 'objects';
import type { Run } from '../record/record.ts';
import type { StepSpec } from '../step/step.ts';
import { gateProposalMove, proposalBodyOf, type ProposalItem } from '../changes/index.ts';
import type { ChangeChoice } from '../../contracts/change-choice.contract.ts';
import { gateProposalName, producerCaller } from '../gate-changes/judged.verb.ts';
import { proposalMade } from '../propose/propose.verb.ts';
import { ProposalDoor } from '../proposal/proposal.store.ts';
import { approvalJudged, approvedApplied, declineProgram } from '../approval/approve.verb.ts';
import { OWNER, type ProposalCaller } from '../caller/index.ts';
import { AlreadyExists, Conflict, Forbidden, NotFound } from '../refusal/refusal.ts';
import { StoreRoot } from '../config/root.store.ts';

/** What the pass did with one definition item: its proposal's name where one is filed, the act, and the machinery's words where it refused. */
export type ProposalDone = { item: string; proposal: string | null; act: ProposalAct; message?: string };

/** The caller an approval's actor is: a user by its name, an agent by its name in the run's factory, the owner where none is recorded. */
const approverCaller = (run: Run, actor: Actor | undefined): ProposalCaller =>
  actor === undefined
    ? OWNER
    : actor.kind === 'user'
      ? { kind: 'user', name: actor.user ?? OWNER_USER, token: actor.token ?? null }
      : { kind: 'agent', agent: actor.agent ?? '', factory: run.factory ?? null };

/** The act a proposal the machine holds in `phase` stands as in the node's record. */
const actOfPhase = (phase: ProposalPhase): ProposalAct =>
  phase === 'declined' ? 'declined' : phase === 'stale' ? 'stale' : phase === 'dropped' || phase === 'failed' ? 'refused' : phase === 'waiting' ? 'waiting' : 'approved';

/**
 * Whether the definition item widens access as it stands now: its proposal's own judgement where one is filed, else the dry judgement
 * `proposalMade` gives it. An item the machinery refuses widens nothing, since nothing of it applies.
 * @param run The run.
 * @param steps The workflow's steps.
 * @param node The applying node.
 * @param producer The step that signed the list off.
 * @param item The definition item.
 */
export const itemWidens = Effect.fnUntraced(function* (run: Run, steps: readonly StepSpec[], node: StepSpec, producer: string, item: ProposalItem) {
  const factory = run.factory ?? DEFAULT_NAMESPACE;
  const filed = yield* Effect.orElseSucceed((yield* ProposalDoor).proposals.read(factory, gateProposalName(run.id, node.name, item.name)), () => undefined);
  if (filed !== undefined) return filed.status.widens === true;
  const made = yield* Effect.result(
    proposalMade(producerCaller(run, steps, producer), factory, proposalBodyOf(item), { home: yield* StoreRoot }, false, gateProposalName(run.id, node.name, item.name)),
  );
  return made._tag === 'Success' && made.success.status.widens === true;
});

/**
 * Carry out the gate's choice on one definition item.
 * @param run The run.
 * @param steps The workflow's steps.
 * @param node The applying node.
 * @param producer The step that signed the list off.
 * @param item The definition item.
 * @param choice What the answers say of it (`changesChosen`).
 * @param approver The actor of the gate's approval, none where it records none.
 */
export const proposalAct = Effect.fnUntraced(function* (
  run: Run,
  steps: readonly StepSpec[],
  node: StepSpec,
  producer: string,
  item: ProposalItem,
  choice: ChangeChoice,
  approver: Actor | undefined,
) {
  const factory = run.factory ?? DEFAULT_NAMESPACE;
  const home = yield* StoreRoot;
  const place = { home };
  const name = gateProposalName(run.id, node.name, item.name);
  const door = (yield* ProposalDoor).proposals;
  const done = (proposal: string | null, act: ProposalAct, message?: string): ProposalDone => ({
    item: item.name,
    proposal,
    act,
    ...(message === undefined ? {} : { message }),
  });
  let current = yield* door.read(factory, name);
  const move = gateProposalMove(choice, current?.status.phase ?? null);
  switch (move.kind) {
    case 'left':
      return done(current === undefined ? null : name, 'unanswered');
    case 'declined':
      return done(null, 'declined');
    case 'settled':
      return done(name, actOfPhase(move.phase));
    case 'file':
    case 'move':
      break;
  }
  if (move.kind === 'file') {
    const made = yield* Effect.result(proposalMade(producerCaller(run, steps, producer), factory, proposalBodyOf(item), place, false, name));
    if (made._tag === 'Failure') {
      const f = made.failure;
      return done(null, f instanceof Conflict || f instanceof AlreadyExists || f instanceof NotFound ? 'stale' : 'refused', f.message);
    }
    const created = yield* Effect.result(door.create(made.success));
    if (created._tag === 'Failure' && !(created.failure instanceof AlreadyExists)) return done(null, 'refused', created.failure.message);
    current = created._tag === 'Success' ? created.success : yield* door.read(factory, name);
    if (current === undefined) return done(null, 'refused', `${name} could not be read after it was filed: the next pass tries again.`);
  }
  if (current === undefined) return done(null, 'refused');
  const next = gateProposalMove(choice, current.status.phase);
  if (next.kind === 'move' && next.event === 'decline') {
    const declined = yield* Effect.result(declineProgram(OWNER, factory, name));
    return declined._tag === 'Success' ? done(name, 'declined') : done(name, 'refused', declined.failure.message);
  }
  if (next.kind !== 'move') return done(name, next.kind === 'settled' ? actOfPhase(next.phase) : 'unanswered');
  const judged = yield* Effect.result(approvalJudged(approverCaller(run, approver), current, true, place));
  if (judged._tag === 'Failure')
    return done(name, judged.failure instanceof Forbidden ? 'waiting' : 'refused', judged.failure.message);
  const approved = yield* Effect.result(approvedApplied(current, judged.success, place));
  if (approved._tag === 'Failure') return done(name, 'refused', approved.failure.message);
  return done(name, actOfPhase(approved.success.status.phase));
});
