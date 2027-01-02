/**
 * The program controller: it owns the Programs a factory's template declares. Each beat (`programsOnce`, in `program/program.verb.ts`) it
 * files the long-lived task of a program declared and held by none, or by one that was stopped on request, tells a shared one which
 * factories it serves, and asks to stop the task that serves none; it writes its record, the rows of `program_tasks`,
 * which a Program's phase is read off (`programStatus`). It wakes on a write of `/registry/factories/`, `/registry/applied/` or a
 * Secret (`/secrets/`), whose key a program may wait for, and its backstop is 5 seconds.
 *
 * A verb: it reaches the runtime through the client, by `programsOnce`; run by `up` (`daemon/up.verb.ts`).
 */
import { Cause, Effect, type Duration } from 'effect';
import { APPLIED_PREFIX, FACTORIES_PREFIX } from '../factory/door/index.ts';
import { paced } from '../pace/paced.verb.ts';
import { programsOnce } from '../program/program.verb.ts';
import { SECRETS_PREFIX } from '../secret/secret.store.ts';

/** The controller's backstop: how often it reads the factories' programs and the engine again with no write to wake it. */
const PROGRAMS_EVERY = '5 seconds';

/**
 * The controller, for as long as it runs: a beat on a write of the factories or of a Secret, and each `every` (`paced`); a beat that fails
 * is a warning, and the next is tried a beat later.
 * @param every The backstop: how long it waits for a write before it beats anyway.
 */
export const programController = (every: Duration.Input = PROGRAMS_EVERY) =>
  paced(
    () =>
      Effect.suspend(() => programsOnce()).pipe(
        Effect.catchCause((cause) => Effect.logWarning(`The programs could not be kept this beat: ${Cause.pretty(cause)}`)),
      ),
    { every, wakes: { under: [FACTORIES_PREFIX, APPLIED_PREFIX, SECRETS_PREFIX] } },
  );
