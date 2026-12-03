/**
 * The program controller: it owns the Programs a factory's template declares. Each beat (`programsOnce`, in `program/program.verb.ts`) it
 * files the long-lived task of a program declared and held by none, and asks to stop the task of one whose declaration is gone; it
 * writes its record `programs.json`, which a Program's phase is read off (`programStatus`). It wakes on a write of
 * `/registry/factories/` or `/registry/applied/`, and its backstop is 5 seconds.
 *
 * A verb: it reaches the runtime through the client, by `programsOnce`; run by `up` (`daemon/up.verb.ts`).
 */
import { Cause, Effect, type Duration } from 'effect';
import { APPLIED_PREFIX, FACTORIES_PREFIX } from '../factory/door/index.ts';
import { paced } from '../forget/prune/free.verb.ts';
import { programsOnce } from '../program/program.verb.ts';

/** The controller's backstop: how often it reads the factories' programs and the engine again with no write to wake it. */
const PROGRAMS_EVERY = '5 seconds';

/**
 * The controller, for as long as it runs: a beat on a write of the factories, and each `every` (`paced`); a beat that fails is a
 * warning, and the next is tried a beat later.
 * @param holdsLimit Asks whether the host holds a memory limit, so a program's task is filed with one (`programsBeat`).
 * @param every The backstop: how long it waits for a write before it beats anyway.
 */
export const programController = (holdsLimit: () => boolean, every: Duration.Input = PROGRAMS_EVERY) =>
  paced(
    () =>
      Effect.suspend(() => programsOnce(holdsLimit)).pipe(
        Effect.catchCause((cause) => Effect.logWarning(`The programs could not be kept this beat: ${Cause.pretty(cause)}`)),
      ),
    { every, wakes: { under: [FACTORIES_PREFIX, APPLIED_PREFIX] } },
  );
