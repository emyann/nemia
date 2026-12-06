/**
 * What a call of the api becomes once the roles bound to its caller have judged it (agent-orchestrator, src/role/verdict.ts,
 * `callVerdictOf`): `granted`, answered as it is; `recorded`, answered as it is and kept as a call no role granted (`ungrantedRecorded`);
 * or `refused`, answered 403 (`Forbidden`, reason `ungranted`). It reads the judgement (`grantOf`, proved by `role-grant.contract.ts`),
 * who calls, and the access modes in force for the call: the mode of the factory the request acts in, and the mode of the caller's own
 * factory, each `record` where there is no such factory or its record names no mode. A user, signed in by a standing token, is held to
 * the bindings that name it whatever the modes: a call they do not grant is refused at `record` too, and kept nowhere, since the factory's
 * ungranted calls offer bindings to a factory's own sessions. The owner is a user like any other, granted everything by `system:owner`.
 * A session's call no role grants is refused where a factory at `refuse` says so, as Kubernetes' Pod Security admission enforces a
 * namespace's level on what is admitted there; at `record`, which every factory starts at, it is answered as it always was and only
 * recorded. A call the person keeps (`held`: a command asked of the person first, or out of an agent's reach, as `requestClassOf` reads
 * the request) is refused to a session where no role grants it at every mode: recording loosens nothing the person kept before roles
 * decided it. Pure.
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
 * What a judged call becomes: `granted`; `recorded`; or `refused`, by what refuses it (`user`, the caller is a user, held to its bindings
 * at every mode; else `person`, a call the person keeps, at every mode; else `request`, the factory the request acts in, where it
 * refuses; else `caller`, the caller's own factory), which the refusal's words name.
 */
export type CallVerdict =
  | { readonly kind: 'granted' }
  | { readonly kind: 'recorded' }
  | { readonly kind: 'refused'; readonly by: 'user' | 'person' | 'request' | 'caller' };

/** Whether one of the modes in force refuses. */
const refusing = (modes: CallModes) => modes.request === 'refuse' || modes.caller === 'refuse';

const callVerdictSpec = spec<(answer: GrantAnswer, caller: GrantCaller, modes: CallModes, held: boolean) => CallVerdict>({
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
      condition: ({ input: [answer, caller, , held], output }) =>
        answer.decision !== 'ungranted' || !held || caller.kind === 'user' || (output.kind === 'refused' && output.by === 'person'),
    },
    onlyAHeldCallIsRefusedForThePerson: {
      description: 'A refusal says the person keeps the call only where the call is one the person keeps',
      condition: ({ input: [, , , held], output }) => output.kind !== 'refused' || output.by !== 'person' || held,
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
        'A session’s call no role grants, that the person does not keep, is answered and recorded, as today, where every mode in force is record',
      condition: ({ input: [answer, caller, modes, held], output }) =>
        answer.decision !== 'ungranted' || caller.kind === 'user' || held || refusing(modes) || output.kind === 'recorded',
    },
    onlyAUserOrAFactoryAtRefuseOrAHeldCallRefuses: {
      description: 'A call is refused only where a user made it, or the person keeps it, or a mode in force is refuse',
      condition: ({ input: [, caller, modes, held], output }) =>
        output.kind !== 'refused' || caller.kind === 'user' || held || refusing(modes),
    },
    theRefusalNamesTheFactoryThatRefuses: {
      description:
        'A refusal by neither a user nor the person names the factory the request acts in where it refuses, and the caller’s own only where that one is at record',
      condition: ({ input: [, , modes], output }) =>
        output.kind !== 'refused' ||
        output.by === 'user' ||
        output.by === 'person' ||
        (output.by === 'request' ? modes.request === 'refuse' : modes.request === 'record' && modes.caller === 'refuse'),
    },
  },
});

/**
 * `callVerdictOf`'s type, which `src/role/verdict.ts` takes: what a judged call becomes, from the judgement, its caller, the modes and
 * whether the person keeps the call.
 */
export type CallVerdictOf = Implementation<typeof callVerdictSpec>;
