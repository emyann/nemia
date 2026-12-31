/**
 * What a call of the api becomes once the roles bound to its caller have judged it (agent-orchestrator, src/role/verdict.ts,
 * `callVerdictOf`): `granted`, answered as it is; `recorded`, answered as it is and kept as a call no role granted (`ungrantedRecorded`);
 * or `refused`, answered 403 (`Forbidden`, reason `ungranted`). It reads the judgement (`grantOf`, proved by `role-grant.contract.ts`),
 * who calls, the access modes in force for the call (the mode of the factory the request acts in, and the mode of the caller's own
 * factory, each `record` where there is no such factory or its record names no mode), whether the person keeps the call, and whether
 * it writes into a factory other than the caller's own. A user, signed in by a standing token, is held to the bindings that name it
 * whatever the modes: a call they do not grant is refused at `record` too, and kept nowhere, since the factory's ungranted calls offer
 * bindings to a factory's own sessions. The owner is a user like any other, granted everything by `system:owner`. A session's call no role
 * grants is refused at every mode where the person keeps it (`held`: a command asked of the person first, or out of an agent's reach, as
 * `requestClassOf` reads the request), and where it writes into another factory than its own (`outside`): a session needs a role
 * outside its own factory, so no binding is a factory left alone, and a store-wide session (Nemia's) has no own factory. Otherwise it is
 * refused where a factory at `refuse` says so, as Kubernetes' Pod Security admission enforces a namespace's level on what is admitted
 * there; at `record`, which every factory starts at, it is answered as it always was and only recorded. Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { AccessMode } from 'objects';
import type { GrantAnswer, GrantCaller } from './role-grant.contract.ts';

/**
 * A factory's access mode: `record`, a call no role grants is answered and recorded; `refuse`, it is answered 403 and recorded. The
 * same words as `objects`' `ACCESS_MODES`, which the code hands in.
 */
export type CallMode = AccessMode;

/**
 * The modes in force for one call: `request`, the mode of the factory the request acts in; `caller`, the mode of the caller's own
 * factory. Each is `record` where the call names no factory, the caller has none, or that factory's record names no mode.
 */
export type CallModes = { readonly request: CallMode; readonly caller: CallMode };

/**
 * What the call is beside its roles: `held`, the person keeps it (`heldBy`); `outside`, it writes (a verb but get, list and watch) into a
 * factory the request names that is not the caller's own, which a store-wide session's every write into a factory is.
 */
export type CallKept = { readonly held: boolean; readonly outside: boolean };

/**
 * What the roles and the modes make of a call: `granted`; `recorded`; or `refused`, by what refuses it (`user`, the caller is a user,
 * held to its bindings at every mode; else `person`, a call the person keeps, at every mode; else `outside`, a write into another
 * factory than the session's own, at every mode; else `request`, the factory the request acts in, where it refuses; else `caller`, the
 * caller's own factory), which the refusal's words name.
 */
export type RolesVerdict =
  | { readonly kind: 'granted' }
  | { readonly kind: 'recorded' }
  | { readonly kind: 'refused'; readonly by: 'user' | 'person' | 'outside' | 'request' | 'caller' };

/**
 * What a call becomes: what the roles and the modes make of it, or refused before either is read, as a call no agent's or step's session
 * makes (`session`, `sessionBarred`, proved by `session-barred.contract.ts`).
 */
export type CallVerdict = RolesVerdict | { readonly kind: 'refused'; readonly by: 'session' };

/** Whether one of the modes in force refuses. */
const refusing = (modes: CallModes) => modes.request === 'refuse' || modes.caller === 'refuse';

/** Whether the call is refused at every mode, whoever made it: the person keeps it, or it writes outside the caller's own factory. */
const keptEverywhere = (kept: CallKept) => kept.held || kept.outside;

const callVerdictSpec = spec<(answer: GrantAnswer, caller: GrantCaller, modes: CallModes, kept: CallKept) => RolesVerdict>({
  ensures: {
    aUserIsHeldToItsBindings: {
      description: 'A user’s call its bindings do not grant is refused as the user’s, whatever the modes, and never recorded',
      condition: ({ input: [answer, caller], output }) =>
        answer.decision !== 'ungranted' || caller.kind !== 'user' || (output.kind === 'refused' && output.by === 'user'),
    },
    onlyAUserIsRefusedAsAUser: {
      description: 'A refusal names the user only for a call a user made',
      condition: ({ input: [, caller], output }) => output.kind !== 'refused' || output.by !== 'user' || caller.kind === 'user',
    },
    aHeldCallNoRoleGrantsIsRefusedAtEveryMode: {
      description:
        'A session’s call the person keeps that no role grants is refused, at record as at refuse, and the refusal says the person keeps it',
      condition: ({ input: [answer, caller, , kept], output }) =>
        answer.decision !== 'ungranted' || !kept.held || caller.kind === 'user' || (output.kind === 'refused' && output.by === 'person'),
    },
    onlyAHeldCallIsRefusedForThePerson: {
      description: 'A refusal says the person keeps the call only where the call is one the person keeps',
      condition: ({ input: [, , , kept], output }) => output.kind !== 'refused' || output.by !== 'person' || kept.held,
    },
    aWriteOutsideItsFactoryNeedsARole: {
      description:
        'A session’s write into another factory than its own that no role grants is refused at record as at refuse, and the refusal says it is outside, unless the person keeps it',
      condition: ({ input: [answer, caller, , kept], output }) =>
        answer.decision !== 'ungranted' ||
        !kept.outside ||
        kept.held ||
        caller.kind === 'user' ||
        (output.kind === 'refused' && output.by === 'outside'),
    },
    onlyAWriteOutsideIsRefusedAsOutside: {
      description: 'A refusal says the call is outside the caller’s factory only where it writes into another factory',
      condition: ({ input: [, , , kept], output }) => output.kind !== 'refused' || output.by !== 'outside' || kept.outside,
    },
    aGrantedCallIsAnswered: {
      description: 'A call the roles grant is answered as it is, whatever the modes and whoever calls',
      condition: ({ input: [answer], output }) => answer.decision !== 'granted' || output.kind === 'granted',
    },
    onlyAGrantedCallIsGranted: {
      description: 'A call is let through as granted only where the roles grant it, the owner’s as any other',
      condition: ({ input: [answer], output }) => output.kind !== 'granted' || answer.decision === 'granted',
    },
    anUngrantedCallIsRefusedWhereAFactoryRefuses: {
      description: 'A call no role grants is refused where the factory it acts in, or the caller’s own, is at refuse',
      condition: ({ input: [answer, , modes], output }) => answer.decision !== 'ungranted' || !refusing(modes) || output.kind === 'refused',
    },
    anUngrantedCallIsOnlyRecordedAtRecord: {
      description:
        'A session’s call no role grants, in its own factory or reading, that the person does not keep, is answered and recorded where every mode in force is record',
      condition: ({ input: [answer, caller, modes, kept], output }) =>
        answer.decision !== 'ungranted' || caller.kind === 'user' || keptEverywhere(kept) || refusing(modes) || output.kind === 'recorded',
    },
    onlyAUserOrAKeptCallOrAFactoryAtRefuseRefuses: {
      description:
        'A call is refused only where a user made it, the person keeps it, it writes outside its factory, or a mode in force is refuse',
      condition: ({ input: [, caller, modes, kept], output }) =>
        output.kind !== 'refused' || caller.kind === 'user' || keptEverywhere(kept) || refusing(modes),
    },
    theRefusalNamesTheFactoryThatRefuses: {
      description:
        'A refusal by neither a user, the person nor a write outside names the factory the request acts in where it refuses, and the caller’s own only where that one is at record',
      condition: ({ input: [, , modes], output }) =>
        output.kind !== 'refused' ||
        output.by === 'user' ||
        output.by === 'person' ||
        output.by === 'outside' ||
        (output.by === 'request' ? modes.request === 'refuse' : modes.request === 'record' && modes.caller === 'refuse'),
    },
  },
});

/**
 * `callVerdictOf`'s type, which `src/role/verdict.ts` takes: what a judged call becomes, from the judgement, its caller, the modes and
 * whether the person keeps the call or it writes outside the caller's own factory.
 */
export type CallVerdictOf = Implementation<typeof callVerdictSpec>;
