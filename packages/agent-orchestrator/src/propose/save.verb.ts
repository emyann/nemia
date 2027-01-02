/**
 * A factory's Workflow or Agent saved as one call (`saveProgram`): the change is filed as a proposal and approved by its caller together,
 * so a save refused by any judgement leaves no open proposal behind, and one that goes on leaves an applied proposal that records it,
 * with who approved it. Every judgement runs before the first write: the proposal's own (`proposalMade`: the caller may propose there,
 * the spec, the check of each step by the Workflow door's dry-run write and of an Agent by its own door's, the version read still the one
 * served), and the caller's approval of that exact proposal (`approvalJudged`). Only then is the proposal
 * made, approved in the write that files it, so it never waits and the feed never says it does, and applied, the Proposal door writing each
 * phase. And whether a caller's save would be approved by the caller
 * (`saveApprovedFor`), judged by the same approval, so a read and a save agree.
 */
import { Effect } from 'effect';
import { API_VERSION, PROPOSAL_OFFERS, RESOURCE_PLURALS } from 'objects';
import { Conflict, Forbidden } from '../refusal/refusal.ts';
import { appliedWhereDue } from '../approval/approve.verb.ts';
import { approvalJudged } from '../approval/decided.verb.ts';
import { ProposalDoor, type ProposalMade } from '../proposal/proposal.store.ts';
import { proposedByOf, proposalMade } from './propose.verb.ts';
import type { ProposalPlace } from './current.verb.ts';
import type { ProposalCaller } from '../caller/index.ts';

/**
 * `approvalJudged` of a save, its refusal worded for a save: nothing was filed, and the way on is a proposal another approves, or, where
 * the caller lacks a role its own approval takes, that role handed over.
 * @param caller Who saves, and approves.
 * @param made The proposal the save would file.
 * @param place Where the caller's standing is read.
 */
const saveApproved = (caller: ProposalCaller, made: ProposalMade, place: ProposalPlace) =>
  approvalJudged(caller, made, true, place).pipe(
    Effect.mapError((err) => {
      if (err._tag !== 'Forbidden') return err;
      const asked = (err.details.causes ?? []).flatMap(({ field, message }) =>
        field === undefined || message === undefined ? [] : [message],
      );
      return new Forbidden({
        details: err.details,
        message:
          asked.length > 0
            ? `this caller cannot approve its own save, so nothing was filed: ${asked.join('; ')}. Propose the change for another to approve, or be handed the role.`
            : `this caller cannot approve its own save, so nothing was filed: propose the change for another to approve, nemia propose -f <file> -n ${made.metadata.namespace ?? ''}, or bind this caller a role that grants create on proposals/approve and update on ${made.status.changes.map((c) => `${c.resource}/${c.name}`).join(', ')}.`,
      });
    }),
  );

/**
 * The save `body` of `caller` in the factory `factory`, filed, approved by the caller and applied in one call: the
 * proposal, applied and holding who approved it. Judged whole first, so a refusal files nothing: as `proposeProgram` refuses the
 * proposal, a caller that may not approve it (`Forbidden`, with the approval's reason). Where `dryRun`, every judgement is made and
 * nothing is written: the answer is the proposal as it would be filed.
 * @param caller Who saves: a user, or an agent (whose own agent's proposal it never approves).
 * @param factory The factory whose definition is saved.
 * @param body The proposal as `proposeProgram` takes it: the Workflow or the Agent, whole, and a title.
 * @param place Where the definitions are read, judged and written.
 * @param dryRun Whether to judge only, writing nothing.
 */
export const saveProgram = Effect.fn('saveProgram')(function* (
  caller: ProposalCaller,
  factory: string,
  body: unknown,
  place: ProposalPlace,
  dryRun: boolean,
) {
  const made = yield* proposalMade(caller, factory, body, place, true);
  const approvedBy = yield* saveApproved(caller, made, place);
  if (dryRun) return made;
  const applied = yield* appliedWhereDue(yield* (yield* ProposalDoor).proposals.create(made, approvedBy), place);
  if (!PROPOSAL_OFFERS[applied.status.phase].undo)
    return yield* Effect.fail(
      new Conflict({
        details: { kind: 'Proposal', name: applied.metadata.name },
        message: `the save was filed as ${applied.metadata.name} and approved, and was not applied: ${applied.status.message ?? 'read it'} (nemia get proposal ${applied.metadata.name} -n ${factory}).`,
      }),
    );
  return applied;
});

/**
 * Whether the save of the `kind` `name` of `factory` by `caller` would be approved by the caller: the approval of a change that
 * updates it and grants nothing, judged as `saveProgram` judges it, from the same standing. False where a role does not grant it, for an
 * agent always (it never approves its own agent's proposal), and where the caller may not propose in the factory.
 * @param caller Who would save.
 * @param factory The factory the definition is in.
 * @param kind What the definition is: a Workflow or an Agent, the two a save files, or the Factory, whose settings a client changes by a
 * proposal it approves itself.
 * @param name The definition's name.
 * @param place Where the caller's standing is read.
 */
export const saveApprovedFor = Effect.fn('saveApprovedFor')(function* (
  caller: ProposalCaller,
  factory: string,
  kind: 'Workflow' | 'Agent' | 'Factory',
  name: string,
  place: ProposalPlace,
) {
  const made: ProposalMade = {
    apiVersion: API_VERSION,
    kind: 'Proposal',
    metadata: { name: '', namespace: factory, creationTimestamp: '', resourceVersion: '' },
    spec: { objects: [{ kind, metadata: { name }, verb: 'update' }], title: `Save ${name}` },
    status: {
      proposedBy: proposedByOf(caller),
      changes: [{ resource: RESOURCE_PLURALS[kind], name, verb: 'update', access: 'same' }],
      widens: false,
    },
  };
  const verdict = yield* Effect.result(approvalJudged(caller, made, true, place));
  return verdict._tag === 'Success';
});
