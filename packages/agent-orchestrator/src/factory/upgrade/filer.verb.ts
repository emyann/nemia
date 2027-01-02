/**
 * Who files a factory's upgrade or make, for the rule that some are a person's alone (`upgradeFiler`): the request's caller
 * (`requestCaller`), a user only where it holds the built-in role `unvouched-code` (`keptHeld`), which the owner does.
 */
import { Effect } from 'effect';
import { Forbidden } from '../../refusal/refusal.ts';
import { personFixes } from '../../fixes/index.ts';
import { keptHeld, keptRefusal } from '../../role/kept.verb.ts';
import { requestCaller } from '../../token/request-caller.verb.ts';
import { upgradeFiler } from './person-files.ts';

/**
 * Refuses the filing of what is a person's alone: `Forbidden`, `PersonOnly` for an agent's session, `Ungranted` for a user who does not
 * hold `unvouched-code`; a token refused is refused `Conflict`. Reads no caller where `personOnly` is false.
 * @param personOnly Whether what is filed is a person's alone (`movesPersonOnly`).
 * @param factory The factory, named in a refusal.
 * @param held Where the role is held: the factory, or null for one not made yet, which a ClusterRoleBinding alone gives.
 * @param notDone What a refusal says was not done.
 */
export const filedByAPerson = Effect.fn('filedByAPerson')(function* (
  personOnly: boolean,
  factory: string,
  held: string | null,
  notDone: string,
) {
  if (!personOnly) return;
  const object = { kind: 'Factory', name: factory } as const;
  const caller = yield* requestCaller(object, notDone);
  const verdict = upgradeFiler(caller.kind, true, caller.kind === 'user' && (yield* keptHeld('unvouched-code', held, caller)));
  if (verdict.kind === 'files') return;
  const does = "taking code to run from a catalog nobody vouched for, or a role that sets the factory's Secrets,";
  return yield* Effect.fail(
    verdict.reason === 'Ungranted'
      ? keptRefusal('unvouched-code', held, caller, { object, field: 'spec.template', does, notDone })
      : new Forbidden({
          message: `${does} is a person's to file, not an agent's session's. ${notDone}`,
          details: { ...object, causes: [{ reason: 'PersonOnly' }], remedies: personFixes() },
        }),
  );
});
