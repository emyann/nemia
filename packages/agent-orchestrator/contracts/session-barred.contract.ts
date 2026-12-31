/**
 * Which calls no agent's or step's session makes, whatever its roles and whatever the access modes (agent-orchestrator,
 * src/role/session-barred.ts, `sessionBarred`): a write of a Secret. A value set by a session would have been in that session's own
 * words first, and a session that could replace one could hand a server a credential nobody gave. `callJudged`
 * (src/role/judged.verb.ts) asks it before it reads a role or a mode, so the api refuses the call and a caller that asks whether it may
 * do it is told no, by one judgement. A user and a program pass to the roles, which decide as for any other resource. Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { GrantCaller, GrantRequest } from './role-grant.contract.ts';

/** The resource whose writes no agent's or step's session makes: `objects`' plural of the kind `Secret`, its sub-resources included. */
const BARRED = 'secrets';

/** Whether the call only reads. */
const reads = (request: GrantRequest) => request.verb === 'get' || request.verb === 'list' || request.verb === 'watch';

/** Whether the caller's token was minted for an agent or for a step. */
const isSession = (caller: GrantCaller) => caller.kind === 'subject' && (caller.holds === 'agent' || caller.holds === 'step');

const sessionBarredSpec = spec<(request: GrantRequest, caller: GrantCaller) => boolean>({
  ensures: {
    noSessionWritesASecret: {
      description: 'A write of a Secret, or of a key of one, is barred to a token minted for an agent or for a step, in whatever factory',
      condition: ({ input: [request, caller], output }) => request.resource !== BARRED || reads(request) || !isSession(caller) || output,
    },
    aUserAndAProgramPassToTheRoles: {
      description: 'Nothing is barred to a user or to a program: the roles bound to them decide',
      condition: ({ input: [, caller], output }) => isSession(caller) || !output,
    },
    aReadIsTheRoles: {
      description: 'A read is never barred: which keys are set is what a session is told of a Secret',
      condition: ({ input: [request], output }) => !reads(request) || !output,
    },
    nothingButASecretIsBarred: {
      description: 'A call on any other resource is never barred here',
      condition: ({ input: [request], output }) => request.resource === BARRED || !output,
    },
  },
});

/** `sessionBarred`'s type, which `src/role/session-barred.ts` takes: whether the call is one no agent's or step's session makes. */
export type SessionBarred = Implementation<typeof sessionBarredSpec>;
