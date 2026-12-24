/**
 * A refusal: an `Error` whose words say what to do next and whose `exitCode` is 2, tagged with what it refuses, so an Effect picks it out
 * with `Effect.catchTag` and a caller of `nemia` or the api reads its kind from `_tag`.
 *
 * Imported from `effect/Data` alone, never the `effect` barrel: `agent-orchestrator/run` and `agent-orchestrator/workflow` load this file,
 * and `test/refusal.test.ts` pins how many modules they load. A reader of `exitCode === 2` needs no change, since each class carries it.
 */
import { TaggedError } from 'effect/Data';
import type { AccessRefusal, ConditionWriteRefusal, ProposalRefusal, RunCause, StatusCause, StatusDetails } from 'objects';

type ForbiddenCause = StatusCause & {
  readonly reason:
    | ProposalRefusal
    | AccessRefusal
    | Extract<ConditionWriteRefusal, 'OwnStep' | 'Unwritten'>
    | Extract<RunCause, 'NotAllowed'>;
};

/**
 * What is asked of is not there: no run by that id. Answered as the `NotFound` reason. `details` names the served object (`kind`,
 * `name`) that
 * is not there.
 */
export class NotFound extends TaggedError('NotFound')<{ readonly message: string; readonly details?: StatusDetails }> {
  readonly exitCode = 2;
}

/**
 * What is asked to be made is there already: a name taken. Answered as the `AlreadyExists` reason, a `Conflict` class at 409.
 * `details` names
 * the served object (`kind`, `name`) that holds the name.
 */
export class AlreadyExists extends TaggedError('AlreadyExists')<{ readonly message: string; readonly details?: StatusDetails }> {
  readonly exitCode = 2;
}

/**
 * What is asked is well formed, and the state of a run or of the store forbids it: a step already approved, a store another process holds.
 * `details.users` names the steps, as `<workflow>/<step>`, that still hold what is asked of, where that is why: an agent a step
 * still names.
 */
export class Conflict extends TaggedError('Conflict')<{ readonly message: string; readonly details?: StatusDetails }> {
  readonly exitCode = 2;
}

/** What is given is wrong: an id, a flag, a cap, a workflow's shape, a file of settings. */
export class Invalid extends TaggedError('Invalid')<{ readonly message: string; readonly details?: StatusDetails }> {
  readonly exitCode = 2;
}

/**
 * Who asks may not do what it asks of a proposal: a session proposing in another factory, a caller approving what the
 * machinery does not let it (`proposalApproval`'s reason, `Escalates` where it would grant past what the caller holds), a credential of
 * `owner` minted or retired by another (`OwnerCredential`), a call that needs a user made by a session (`NoUser`), or a
 * step's own session writing a condition its step waits on (`OwnStep`), or an upload link or an export link used for another factory
 * than the one it was made for (`OtherFactory`). Its first cause, `details.causes[0].reason`, is the one `objects`'
 * `Forbidden` answers with, so `details` is required.
 */
export class Forbidden extends TaggedError('Forbidden')<{
  readonly message: string;
  readonly details: StatusDetails & { readonly causes: readonly [ForbiddenCause, ...StatusCause[]] };
}> {
  readonly exitCode = 2;
}

/**
 * The refusal of the class a judged kind names: a version judgement answers a kind and its words, and the door that knows the served
 * object adds `details`.
 * @param kind The class to build: what the judgement chose.
 * @param fields The refusal's words and the `details` that name the served object.
 */
export const refusalOf = (
  kind: 'NotFound' | 'AlreadyExists' | 'Conflict' | 'Invalid',
  fields: { readonly message: string; readonly details: StatusDetails },
) =>
  kind === 'NotFound'
    ? new NotFound({ message: fields.message, details: fields.details })
    : kind === 'AlreadyExists'
      ? new AlreadyExists({ message: fields.message, details: fields.details })
      : kind === 'Conflict'
        ? new Conflict({ message: fields.message, details: fields.details })
        : new Invalid({ message: fields.message, details: fields.details });

/** Every refusal the orchestrator throws, by its kind. */
export type Refusal = NotFound | AlreadyExists | Conflict | Invalid | Forbidden;

/**
 * Whether `err` is one of the orchestrator's refusals, by its class: a plain `Error` carrying `exitCode` 2 is not.
 * @param err What was thrown or failed with.
 */
export const isRefusal = (err: unknown): err is Refusal =>
  err instanceof NotFound || err instanceof AlreadyExists || err instanceof Conflict || err instanceof Invalid || err instanceof Forbidden;
