/**
 * The proposer of an owner's resolution as the command line gives it (`ResolutionProposer`, `proposer.verb.ts`): the object proposed with
 * `proposeProgram` at the version it is at now (`currentOf`) — an update, a creation where nothing is at its name, a removal where it is
 * given no spec; the Factory and a Hire always an update, a Hire whose spec hires no one its step fired — by the caller the session's token
 * in `WF_SESSION_TOKEN` names (`sessionCaller`): the person from a shell, the session's agent from a session, held to its own factory. A
 * token refused is refused `Conflict`; the rest as `proposeProgram` refuses it, another factory's session among them (`Forbidden`). The
 * api's (`withResolutionProposerAs`) proposes the same by the request's caller.
 */
import { Effect } from 'effect';
import type { ProposedObject } from 'objects';
import { setting } from '../../config/config.store.ts';
import { StoreRoot } from '../../config/root.store.ts';
import { Conflict } from '../../refusal/refusal.ts';
import type { ProposalCaller } from '../../caller/index.ts';
import { sessionCaller } from '../../token/caller.verb.ts';
import { proposeProgram } from '../../propose/propose.verb.ts';
import { currentOf, type ProposalPlace } from '../../propose/current.verb.ts';
import { ResolutionProposer, type ResolutionProposed } from './proposer.verb.ts';

/** The objects of `factory` proposed as their specs, or their removal, in one proposal by `caller` at `place`, each at the version
 * it is at now: the proposal's name. */
const proposedBy = (caller: ProposalCaller, place: ProposalPlace) =>
  ((factory, owned, title, body) =>
    Effect.gen(function* () {
      const objects: ProposedObject[] = [];
      for (const { kind, name, spec } of owned) {
        const now = yield* currentOf(place, factory, kind, name);
        const verb = spec === undefined ? 'delete' : now.version === null && kind !== 'Factory' ? 'create' : 'update';
        objects.push({
          kind,
          metadata: { name, ...(now.version !== null && { resourceVersion: now.version }) },
          verb,
          ...(spec === undefined ? {} : { spec }),
        });
      }
      const proposal = yield* proposeProgram(caller, factory, { objects, title, body }, place);
      return proposal.metadata.name;
    })) satisfies ResolutionProposed;

/**
 * The objects of `factory` proposed as their specs, or their removal, in one proposal by the session's caller: the proposal's name.
 * @param factory The factory's name.
 * @param owned Each object: its kind (a Workflow, an Agent, a Skill, a Hire or the Factory), its name, and its spec or undefined
 * for a removal.
 * @param title The proposal's one-line title.
 * @param body What the proposal says of itself beyond its title, as Markdown.
 */
const resolutionProposed: ResolutionProposed = (factory, owned, title, body) =>
  Effect.gen(function* () {
    const place: ProposalPlace = { home: yield* StoreRoot };
    const caller = yield* sessionCaller(yield* setting('sessionToken'));
    if (caller.kind === 'refused')
      return yield* Effect.fail(
        new Conflict({
          message: `nemia factory resolve: the session token in WF_SESSION_TOKEN is refused (${caller.reason}): run it from the session its run filed, or from your own shell, where none is set. Nothing was proposed; your choice is kept.`,
          details: { kind: 'Factory', name: factory, causes: [{ reason: caller.reason }] },
        }),
      );
    return yield* proposedBy(caller, place)(factory, owned, title, body);
  });

/**
 * `program` given the command line's proposer of an owner's resolution.
 * @param program The program that may propose a resolution.
 */
export const withResolutionProposer = <A, E, R>(program: Effect.Effect<A, E, R>) =>
  Effect.provideService(program, ResolutionProposer, resolutionProposed);

/**
 * `program` given the api's proposer of an owner's resolution: by `caller`, the request's, at `place`, the store and repository the
 * request is served at.
 * @param caller The request's caller, by whom the resolution is proposed.
 * @param place The store and repository the request is served at.
 */
export const withResolutionProposerAs =
  (caller: ProposalCaller, place: ProposalPlace) =>
  <A, E, R>(program: Effect.Effect<A, E, R>) =>
    Effect.provideService(program, ResolutionProposer, proposedBy(caller, place));
