/**
 * What a call of the api becomes once the roles bound to its caller have judged it (agent-orchestrator, src/role/verdict.ts,
 * `callVerdictOf`): `granted`, answered as it is; `recorded`, answered as it is and kept as a call no role granted (`ungrantedRecorded`);
 * or `refused`, answered 403 (`Forbidden`, reason `ungranted`) and kept as well. It reads the judgement (`grantOf`, proved by
 * `role-grant.contract.ts`), who calls, and the access modes in force for the call: the mode of the factory the request acts in, and the
 * mode of the caller's own factory, each `record` where there is no such factory or its record names no mode. A factory at `refuse`
 * refuses what no role grants of the calls its own team makes and of the calls made into it, as Kubernetes' Pod Security admission
 * enforces a namespace's level on what is admitted there; at `record`, which every factory starts at, a call no role grants is answered as
 * it always was and only recorded. A call the person keeps (`held`: a command asked of the person first, or out of an agent's reach, as
 * `requestClassOf` reads the request) is refused where no role grants it at every mode: recording loosens nothing the person kept before
 * roles decided it. The person is granted everything, so is never recorded nor refused. Pure.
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
 * What a judged call becomes: `granted`; `recorded`; or `refused`, by what refuses it (`person`, a call the person keeps, at every mode;
 * else `request`, the factory the request acts in, where it refuses; else `caller`, the caller's own factory), which the refusal's words
 * name.
 */
export type CallVerdict =
  | { readonly kind: 'granted' }
  | { readonly kind: 'recorded' }
  | { readonly kind: 'refused'; readonly by: 'person' | 'request' | 'caller' };

/** Whether one of the modes in force refuses. */
const refusing = (modes: CallModes) => modes.request === 'refuse' || modes.caller === 'refuse';

const callVerdictSpec = spec<(answer: GrantAnswer, caller: GrantCaller, modes: CallModes, held: boolean) => CallVerdict>({
  requires: ({ input: [answer, caller] }) => caller.kind !== 'person' || answer.decision === 'granted',
  ensures: {
    aHeldCallNoRoleGrantsIsRefusedAtEveryMode: {
      description:
        'A call the person keeps that no role grants is refused, at record as at refuse, and the refusal says the person keeps it',
      condition: ({ input: [answer, , , held], output }) =>
        answer.decision !== 'ungranted' || !held || (output.kind === 'refused' && output.by === 'person'),
    },
    onlyAHeldCallIsRefusedForThePerson: {
      description: 'A refusal says the person keeps the call only where the call is one the person keeps',
      condition: ({ input: [, , , held], output }) => output.kind !== 'refused' || output.by !== 'person' || held,
    },
    aGrantedCallIsAnswered: {
      description: 'A call the roles grant is answered as it is, whatever the modes',
      condition: ({ input: [answer], output }) => answer.decision !== 'granted' || output.kind === 'granted',
    },
    onlyAGrantedCallIsGranted: {
      description: 'A call is let through as granted only where the roles grant it',
      condition: ({ input: [answer], output }) => output.kind !== 'granted' || answer.decision === 'granted',
    },
    thePersonIsNeverRefused: {
      description: 'The person is never refused nor recorded, whatever the modes',
      condition: ({ input: [, caller], output }) => caller.kind !== 'person' || output.kind === 'granted',
    },
    anUngrantedCallIsRefusedWhereAFactoryRefuses: {
      description: 'A call no role grants is refused where the factory it acts in, or the caller’s own, is at refuse',
      condition: ({ input: [answer, , modes], output }) => answer.decision !== 'ungranted' || !refusing(modes) || output.kind === 'refused',
    },
    anUngrantedCallIsOnlyRecordedAtRecord: {
      description:
        'A call no role grants that the person does not keep is answered and recorded, as today, where every mode in force is record',
      condition: ({ input: [answer, , modes, held], output }) =>
        answer.decision !== 'ungranted' || held || refusing(modes) || output.kind === 'recorded',
    },
    onlyAFactoryAtRefuseOrAHeldCallRefuses: {
      description: 'A call is refused only where a mode in force is refuse, or where the person keeps it',
      condition: ({ input: [, , modes, held], output }) => output.kind !== 'refused' || refusing(modes) || held,
    },
    theRefusalNamesTheFactoryThatRefuses: {
      description:
        'A refusal of a call the person does not keep names the factory the request acts in where it refuses, and the caller’s own only where that one is at record',
      condition: ({ input: [, , modes], output }) =>
        output.kind !== 'refused' ||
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
