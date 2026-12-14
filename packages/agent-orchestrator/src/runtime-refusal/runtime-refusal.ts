/**
 * A refusal of the runtime, in the orchestrator's: each of the runtime's closed reasons (`RuntimeRefusal`, which `objects` serves as a
 * cause's code) has the one kind it is answered as, so the api answers a coded 4xx and a caller switches on `causes[0].reason`.
 * Pure: it imports the types of `objects` and the refusal classes alone, never the runtime, which `runtime-client.ts` alone reaches.
 */
import type { RuntimeRefusal } from 'objects';
import { Conflict, Invalid, NotFound, type Refusal } from '../refusal/refusal.ts';

/**
 * The kind each runtime reason is answered as: what is not there is `NotFound` (404), what the state of a task or a sign-in forbids is
 * `Conflict` (409), and what is handed or lacked is `Invalid` (422). The compiler holds that every reason has one.
 */
export const RUNTIME_REFUSAL_KINDS = {
  UnknownTask: 'NotFound',
  UnknownBody: 'NotFound',
  NoAccountSignIn: 'NotFound',
  WrongState: 'Conflict',
  Held: 'Conflict',
  NoneWaiting: 'Conflict',
  FiledTwice: 'Conflict',
  Unsupported: 'Invalid',
  BadArgument: 'Invalid',
  MalformedId: 'Invalid',
  NoSocket: 'Invalid',
  NotStarted: 'Invalid',
  Empty: 'Invalid',
  Credential: 'Invalid',
  Spaced: 'Invalid',
  Unreadable: 'Invalid',
  Elsewhere: 'Invalid',
  Denied: 'Invalid',
  NoCode: 'Invalid',
  NoState: 'Invalid',
} as const satisfies Record<RuntimeRefusal, 'NotFound' | 'Conflict' | 'Invalid'>;

/**
 * A runtime refusal as the orchestrator's: its kind by `RUNTIME_REFUSAL_KINDS`, its words as they are, its reason as the first cause.
 * @param refused The runtime's refusal: its words and its reason.
 */
export const runtimeRefused = (refused: { readonly message: string; readonly reason: RuntimeRefusal }) => {
  const { message } = refused;
  const details = { causes: [{ reason: refused.reason }] };
  const kind = RUNTIME_REFUSAL_KINDS[refused.reason];
  return (
    kind === 'NotFound'
      ? new NotFound({ message, details })
      : kind === 'Conflict'
        ? new Conflict({ message, details })
        : new Invalid({ message, details })
  ) satisfies Refusal;
};
