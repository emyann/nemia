/**
 * An approved proposal acted on (`applyProgram`), at approval and on every pass of the tick (`pass.verb.ts`): read again, every object's
 * version read against the one the proposal read and an agent's approval asked again (`proposalApproval`), then `proposalApply` says what
 * becomes of it — applied, each object written in turn (`objectWritten`), recording what each held before and the revisions made, after the
 * proposal is claimed (`applying`, which the person's decline cannot take back, so a decline never leaves the objects written); left
 * waiting on its run; marked stale; sent back to the person; or dropped with its run. A write refused midway leaves it `failed`, naming
 * what was written, and no pass applies it again. Carries nothing between calls.
 */
import { Effect } from 'effect';
import { RESOURCE_PLURALS, type Proposal, type ProposedObject } from 'objects';
import type { ApplyAction } from '../../contracts/proposal-apply.contract.ts';
import type { Refusal } from '../refusal/refusal.ts';
import { proposalApproval } from '../approval/index.ts';
import { thisProcess } from '../daemon/daemon.store.ts';
import { EVENT_OF_ACTION, PROPOSAL_PASS } from '../proposal/machine.ts';
import { proposalApply, proposingRunOf, type RunState } from './apply.ts';
import { currentOf, readFresh, type ProposalPlace } from '../propose/current.verb.ts';
import { verbOf } from '../propose/propose.verb.ts';
import { factsOf, standingOf } from '../approval/standing.verb.ts';
import { holderOf, TokenDoor } from '../token/token.store.ts';
import { objectWritten } from './write.verb.ts';
import { ProposalDoor } from '../proposal/proposal.store.ts';
import { readResolutions } from '../factory/applied/applied.store.ts';
import { resolvedAgain, type ResolvedAgain } from '../factory/upgrade/index.ts';
import { upgradeComposed, upgradeHeld } from '../factory/applied/applied.verb.ts';
import { StoreRoot } from '../config/root.store.ts';

/** How a program reads the state of a proposal's run: as the tick judged it, or as its record says. */
export type RunStateOf = (run: string) => Effect.Effect<RunState | undefined, Refusal>;

/** Each object of `proposal` as it is now: its version, its spec, and whether it is still what the proposal read. */
const nowOf = (place: ProposalPlace, factory: string, objects: readonly ProposedObject[]) =>
  Effect.forEach(objects, (object) =>
    Effect.map(currentOf(place, factory, object.kind, object.metadata.name), (now) => ({
      object,
      now,
      current: verbOf(object) === 'create' ? now.version === null : readFresh(now, object.metadata.resourceVersion),
    })),
  );

/**
 * Whether an agent's approval of `proposal` still holds, `proposalApproval` asked again as if it waited; the person's always does. An
 * approval made under a standing token is judged by that token's own roles, read again, and no longer holds where the token is retired.
 */
const stillApproved = (place: ProposalPlace, factory: string, proposal: Proposal) =>
  Effect.gen(function* () {
    const by = proposal.status.approvedBy;
    if (by === undefined || by.by === 'person' || by.agent === undefined) return true;
    const facts = factsOf(proposal, true);
    const kept = by.token === undefined ? [] : yield* (yield* TokenDoor).persons.list().pipe(Effect.provideService(StoreRoot, place.home));
    const token = kept.find((record) => record.name === by.token);
    const holder = token === undefined ? undefined : holderOf(token);
    if (by.token !== undefined && (holder === undefined || holder.kind !== 'agent' || holder.agent !== by.agent)) return false;
    const standing = yield* standingOf(
      place.home,
      by.agent,
      facts,
      by.token === undefined || holder === undefined || holder.kind !== 'agent'
        ? undefined
        : { name: by.token, factory: holder.factory, roles: holder.roles },
    );
    return proposalApproval({ kind: 'agent', agent: by.agent, factory }, facts, standing).kind === 'approved';
  });

/** `proposal`'s status without its phase and its claim, which the door writes, changed by `status`. */
const statusWith = (proposal: Proposal, status: Partial<Omit<Proposal['status'], 'phase' | 'applyingBy'>>) => {
  const { phase: _phase, applyingBy: _claim, ...kept } = proposal.status;
  return { ...kept, ...status };
};

/** The line that reads `object` of `factory` again: `nemia get <resource> <name>`, in the factory unless it is the Factory itself. */
const readAgain = (factory: string, object: ProposedObject) =>
  object.kind === 'Factory'
    ? `nemia get ${RESOURCE_PLURALS.Factory} ${object.metadata.name}`
    : `nemia get ${RESOURCE_PLURALS[object.kind]} ${object.metadata.name} -n ${factory}`;

/**
 * Where `proposal` of `factory` resolves an upgrade's conflicts (`resolutions.json`), the line that proposes its owner again from the
 * choices that still hold, none where one of its conflicts has lost its choice (`upgradeHeld`).
 */
const resolutionOf = (place: ProposalPlace, factory: string, proposal: Proposal) =>
  Effect.gen(function* () {
    const kept = readResolutions(place.home, factory);
    if (kept === undefined) return undefined;
    const held = yield* Effect.provideService(upgradeHeld(factory), StoreRoot, place.home);
    return resolvedAgain(factory, proposal.metadata.name, kept.proposals ?? {}, held?.choices ?? {}, held?.conflicts ?? []);
  });

/** What to do once the proposal cannot apply: resolve its owner's conflicts again where it is a resolution's, else `otherwise`. */
const doNext = (again: ResolvedAgain | undefined, otherwise: string) =>
  again === undefined
    ? otherwise
    : `it resolves the upgrade's conflicts of ${again.owner}, so propose it again on what the tree holds now, your choices kept: ${again.lines.join('; ') || 'a conflict of it changed, so resolve the conflicts nemia get factories names again'}`;

/**
 * The tree a Workflow of `proposal` is judged against as it is written: where it resolves an upgrade's conflicts (`resolutionOf`) and an
 * upgrade of `factory` is due, the tree that upgrade composes (`upgradeComposed`), whose clean merges land only once each conflict is
 * resolved; else none, the factory's tree as it is.
 */
const composedFor = (place: ProposalPlace, factory: string, proposal: Proposal, again: ResolvedAgain | undefined) =>
  again === undefined || !proposal.spec.objects.some((o) => o.kind === 'Workflow')
    ? Effect.succeed(undefined)
    : Effect.provideService(upgradeComposed(factory), StoreRoot, place.home);

/**
 * The status the action other than an apply leaves `proposal` of `factory` with, and a sentence saying why — for a stale one, each
 * object of `changed` that moved since it was read, and the line that reads it again, or, for an upgrade's resolution (`again`), the
 * lines that resolve its conflicts again.
 */
const moved = (
  proposal: Proposal,
  factory: string,
  changed: readonly ProposedObject[],
  action: Exclude<ApplyAction, 'apply' | 'wait'>,
  again: ResolvedAgain | undefined,
) => {
  if (action === 'stale') {
    const named = changed
      .map((o) => (again === undefined ? `${o.kind} ${o.metadata.name} (${readAgain(factory, o)})` : `${o.kind} ${o.metadata.name}`))
      .join(', ');
    return statusWith(proposal, {
      message: `${named || 'an object it carries'} changed since it was read: ${doNext(again, 'read it again and propose from what it holds now')}.`,
    });
  }
  if (action === 'drop') return statusWith(proposal, { message: 'its run was called off before it ended well, so it is not applied.' });
  const { approvedBy: _lapsed, ...status } = statusWith(proposal, {});
  return {
    ...status,
    message: 'the approval it had no longer holds (its roles, its rule or the level changed): it waits on the person again.',
  };
};

/**
 * The approved proposal `name` of `factory` acted on, what `proposalApply` says, its run's state read by `runState`: what it is after.
 * A proposal not approved is answered as it is.
 */
export const applyProgram = Effect.fn('applyProgram')(function* (
  factory: string,
  name: string,
  place: ProposalPlace,
  runState: RunStateOf,
) {
  const door = (yield* ProposalDoor).proposals;
  const proposal = yield* door.read(factory, name);
  if (proposal === undefined || PROPOSAL_PASS[proposal.status.phase] !== 'act') return proposal;
  const objects = yield* nowOf(place, factory, proposal.spec.objects);
  const again = yield* resolutionOf(place, factory, proposal);
  const run = proposal.status.proposedBy.run;
  const action = proposalApply({
    at: proposal.spec.applyAt ?? 'approval',
    run: proposingRunOf(run, run === undefined ? undefined : yield* runState(run)),
    approvedBy: proposal.status.approvedBy?.by ?? 'person',
    current: objects.every((o) => o.current),
    stillApproved: yield* stillApproved(place, factory, proposal),
  });
  const event = EVENT_OF_ACTION[action];
  if (action === 'wait' || event === null) return proposal;
  if (action !== 'apply')
    return yield* door.move(
      proposal,
      event,
      moved(
        proposal,
        factory,
        objects.filter((o) => !o.current).map((o) => o.object),
        action,
        again,
      ),
    );
  const claim = yield* Effect.result(door.move(proposal, 'claim', statusWith(proposal, {}), thisProcess()));
  if (claim._tag === 'Failure') {
    if (claim.failure._tag !== 'Conflict') return yield* Effect.fail(claim.failure);
    return yield* door.read(factory, name);
  }
  const claimed = claim.success;
  const before: ProposedObject[] = objects.flatMap(({ object, now }) =>
    now.version === null
      ? []
      : [{ kind: object.kind, metadata: { name: object.metadata.name, resourceVersion: now.version }, spec: now.spec }],
  );
  const revisions: string[] = [];
  const written: string[] = [];
  const against = yield* composedFor(place, factory, proposal, again);
  for (const { object } of objects) {
    const wrote = yield* Effect.result(objectWritten(place, factory, object, against));
    if (wrote._tag === 'Failure')
      return yield* door.move(
        claimed,
        'fail',
        statusWith(claimed, {
          before,
          revisions,
          written,
          message: `${object.kind} ${object.metadata.name} was refused as it was written: ${wrote.failure.message} What is named in written stands; ${doNext(again, 'propose the rest again')}.`,
        }),
      );
    revisions.push(wrote.success);
    written.push(`${object.kind} ${object.metadata.name}`);
  }
  return yield* door.move(claimed, 'apply', statusWith(claimed, { before, revisions, message: 'applied as a new revision.' }));
});
