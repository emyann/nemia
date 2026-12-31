/**
 * The variables a spawn hands its session from the engine's secrets: what the engine's `secrets` answered for each secret a task
 * names in `config.secretEnv` (`secretEnvOf`), the asking that lays the values on a request (`secretsGiven`), and the runner that asks at
 * every spawn (`secreted`). A holder asks the same way each time it takes a session up (`claude/attached.ts`). The values are never on
 * `config`, which is journalled.
 */
import { Effect } from 'effect';
import type { SecretAsked, SecretEnvOf } from '../../contracts/secret-env.contract.ts';
import { TASK_LABEL } from '../core/labels.ts';
import { RunnerError } from './error.ts';
import type { RunnerOps, SpawnRequest } from './seam.ts';

/**
 * What the engine gives a session's secret: the value of the secret `name` for the task `task`, or `undefined` where it has none.
 * Asked at every spawn and each time a held session is taken up, and kept nowhere.
 */
export type Secrets = (name: string, task: string) => string | undefined;

/**
 * Whether the session starts with every variable its task names, or is refused naming each whose secret was not given.
 * @param asked Each variable the task names, its secret, and the value the engine answered for it.
 */
export const secretEnvOf: SecretEnvOf = (asked) => {
  const unanswered = asked.filter((a) => a.value === undefined).map((a) => a.variable);
  if (unanswered.length > 0) return { kind: 'refused', unanswered };
  return { kind: 'given', env: asked.map((a) => ({ variable: a.variable, value: a.value ?? '' })) };
};

/** `r` with the values its task's secrets have now, or the words it is refused in, naming what was not given. */
type SecretsGiven = { kind: 'given'; request: SpawnRequest } | { kind: 'refused'; message: string };

/**
 * `r` handed the values of the secrets its task names (`SpawnRequest.secretEnv`), asked of `secrets` now: a value `r` already carried is
 * dropped, never handed on. Refused where `secrets` does not give one.
 * @param secrets What the engine gives, or none.
 * @param r The request of a session about to start or to be taken up.
 */
export const secretsGiven = (secrets: Secrets | undefined, r: SpawnRequest) => {
  const { secretEnv: _, ...request } = r;
  const named = Object.entries(r.config?.secretEnv ?? {});
  if (named.length === 0) return { kind: 'given', request } satisfies SecretsGiven;
  const task = r.resource?.[TASK_LABEL];
  if (task === undefined) {
    return {
      kind: 'refused',
      message: `${r.name} carries no task id to ask \`secrets\` for: spawn it through the engine.`,
    } satisfies SecretsGiven;
  }
  const asked: SecretAsked[] = named.map(([variable, secret]) => ({ variable, secret, value: secrets?.(secret, task) }));
  const decided = secretEnvOf(asked);
  if (decided.kind === 'refused') {
    return {
      kind: 'refused',
      message: `${decided.unanswered.map((v) => `\`${v}\``).join(', ')} names a secret the engine gave no value for. Give \`Engine.layer\` a \`secrets\` that answers for it, or take \`secretEnv\` off the task.`,
    } satisfies SecretsGiven;
  }
  const secretEnv = Object.fromEntries(decided.env.map((g) => [g.variable, g.value]));
  return { kind: 'given', request: { ...request, secretEnv } } satisfies SecretsGiven;
};

/**
 * `ops`, with every spawn handed the values of the secrets its task names (`secretsGiven`). A spawn whose secret `secrets` does not give
 * is refused before anything runs.
 * @param ops The runner of a harness.
 * @param secrets What the engine gives, or none.
 */
export const secreted = (ops: RunnerOps, secrets: Secrets | undefined) =>
  ({
    ...ops,
    spawn: (r) => {
      const given = secretsGiven(secrets, r);
      return given.kind === 'given'
        ? ops.spawn(given.request)
        : Effect.fail(new RunnerError({ verb: 'spawn', refused: true, message: given.message }));
    },
  }) satisfies RunnerOps;
