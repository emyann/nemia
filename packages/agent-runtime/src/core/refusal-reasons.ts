/**
 * Why a verb of the runtime refuses, a closed set of the runtime's own: the `reason` of each `*Refused`, kept by `refusalWords` and
 * printed by `ae` beside the sentence. Chosen by fault, not by class, since one verb's class mixes faults a caller handles apart.
 */
import type { AppendRefusalReason } from '../../contracts/journal.contract.ts';
import type { CallbackRefusal } from '../../contracts/mcp-callback.contract.ts';
import type { ClaudeLoginCodeRefusal } from '../../contracts/claude-login-code.contract.ts';

/**
 * The reasons, each said by what it covers: `UnknownTask` (the id names no task in this store), `UnknownBody` (no body by that
 * reference), `NoAccountSignIn` (the harness has no account sign-in on this engine), `WrongState` (the lifecycle or the session does
 * not take the verb now), `Held` (something else holds what is asked), `NoneWaiting` (no sign-in waits for the code or the
 * callback), `FiledTwice` (a task by that id is filed already), `Unsupported` (the harness or the store lacks the capability),
 * `BadArgument` (what was handed is not what the verb takes), `MalformedId` (an id no file can be named by), `NoSocket` (the host
 * refuses the socket a session's end is heard on), `NotStarted` (the harness gave no address or code to sign in with), then the pasted
 * sign-in code's (`Empty`, `Credential`, `Spaced`) and the pasted callback's (`Unreadable`, `Elsewhere`, `Denied`, `NoCode`, `NoState`).
 */
export const REFUSAL_REASONS = [
  'UnknownTask',
  'UnknownBody',
  'NoAccountSignIn',
  'WrongState',
  'Held',
  'NoneWaiting',
  'FiledTwice',
  'Unsupported',
  'BadArgument',
  'MalformedId',
  'NoSocket',
  'NotStarted',
  'Empty',
  'Credential',
  'Spaced',
  'Unreadable',
  'Elsewhere',
  'Denied',
  'NoCode',
  'NoState',
] as const satisfies readonly (
  | AppendRefusalReason
  | CallbackRefusal
  | ClaudeLoginCodeRefusal
  | 'UnknownTask'
  | 'UnknownBody'
  | 'NoAccountSignIn'
  | 'WrongState'
  | 'Held'
  | 'NoneWaiting'
  | 'Unsupported'
  | 'BadArgument'
  | 'NoSocket'
  | 'NotStarted'
)[];

/** One of `REFUSAL_REASONS`. */
export type RefusalReason = (typeof REFUSAL_REASONS)[number];
