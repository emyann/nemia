/**
 * Who may answer a gate that names a role, judged at the answer: the bindings are read then, never frozen with the run, so a role handed
 * on or taken back holds from the next answer. Every answer of a step at its gate passes here, whichever door it came by: an approval, an
 * approval taken back, and the work sent back. A gate that names no role is judged by the api's roles alone.
 */
import { Effect } from 'effect';
import type { RoleSubject } from 'objects';
import { grantCallerOf, type ProposalCaller } from '../caller/index.ts';
import type { Run } from '../record/record.ts';
import { Forbidden } from '../refusal/refusal.ts';
import { gateAnswerOf, gateHoldersOf, subjectSaid } from '../role/gate-role.ts';
import { boundGrantsFor } from '../role/grant.verb.ts';
import type { StepSpec } from '../step/step.ts';

/** The factory of a run that names none. */
const NO_FACTORY = 'default';

/**
 * The role the gate of `step` names, or null where it has no gate or its gate names none.
 * @param step The step, undefined where the run has none by the name asked.
 */
export const gateRoleNamed = (step: Pick<StepSpec, 'gate'> | undefined) => (typeof step?.gate === 'object' ? step.gate.role : null);

/**
 * The factory whose bindings say who may answer a gate of `run`.
 * @param run The run.
 */
export const gateFactoryOf = (run: Pick<Run, 'factory'>) => run.factory ?? NO_FACTORY;

/**
 * Who may answer the gates of `run` that name one of `roles` now, by the role (`gateHoldersOf`): the bindings read once, and none where no
 * gate names a role.
 * @param run The run the gates are in.
 * @param roles The roles its gates name.
 */
export const gateHoldersNow = Effect.fnUntraced(function* (run: Pick<Run, 'factory'>, roles: readonly string[]) {
  if (roles.length === 0) return new Map<string, readonly RoleSubject[]>();
  const factory = gateFactoryOf(run);
  const bound = yield* boundGrantsFor(factory);
  return new Map(roles.map((role) => [role, gateHoldersOf(role, factory, bound)] satisfies [string, readonly RoleSubject[]]));
});

/**
 * Refuse (`Forbidden`) an answer at the gate of `step` from a caller who does not hold the role it names, naming the role, who holds it
 * now and how it is handed over. A gate that names no role passes, and reads nothing.
 * @param run The run the gate is in.
 * @param step The gated step, undefined where the run has none by the name asked, which the answer's own refusal says.
 * @param caller Who answers, absent where the call came by no door that knows: it holds no role.
 */
export const answerJudged = Effect.fnUntraced(function* (
  run: Pick<Run, 'id' | 'factory'>,
  step: Pick<StepSpec, 'name' | 'gate'> | undefined,
  caller: ProposalCaller | undefined,
) {
  const role = gateRoleNamed(step);
  if (step === undefined || role === null) return;
  const factory = gateFactoryOf(run);
  const bound = yield* boundGrantsFor(factory);
  if (gateAnswerOf(role, factory, caller === undefined ? null : grantCallerOf(caller), bound) === 'taken') return;
  const holders = gateHoldersOf(role, factory, bound).map(subjectSaid).join(', ');
  return yield* Effect.fail(
    new Forbidden({
      details: { kind: 'Run', name: run.id, causes: [{ reason: 'Ungranted', field: `steps[${step.name}]` }] },
      message: `the gate of ${step.name} takes an answer from the role ${role} alone, held now by ${holders}. Ask one of them to answer it (nemia decide ${run.id}), or to bind you to a role whose rules grant create on gates/answer for ${role}: nemia apply -f <rolebinding.yaml>.`,
    }),
  );
});
