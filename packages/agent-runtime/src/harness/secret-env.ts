/**
 * The variables a spawn hands its session from the engine's secrets: what the engine's `secrets` answered for each secret a task
 * names in `config.secretEnv` (`secretEnvOf`), and the runner that asks at every spawn and lays the values on the request
 * (`secreted`). The values are never on `config`, which is journalled.
 */
import { Effect } from 'effect';
import type { SecretAsked, SecretEnvOf } from '../../contracts/secret-env.contract.ts';
import { TASK_LABEL } from '../core/labels.ts';
import { RunnerError } from './error.ts';
import type { RunnerOps } from './seam.ts';

/**
 * What the engine gives a session's secret: the value of the secret `name` for the task `task`, or `undefined` where it has none.
 * Asked at every spawn and kept nowhere.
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

/**
 * `ops`, with every spawn handed the values of the secrets its task names (`SpawnRequest.secretEnv`), asked of `secrets` then. A spawn
 * whose secret `secrets` does not give is refused before anything runs.
 * @param ops The runner of a harness.
 * @param secrets What the engine gives, or none.
 */
export const secreted = (ops: RunnerOps, secrets: Secrets | undefined) =>
  ({
    ...ops,
    spawn: (r) => {
      const named = Object.entries(r.config?.secretEnv ?? {});
      if (named.length === 0) return ops.spawn(r);
      const task = r.resource?.[TASK_LABEL];
      if (task === undefined) {
        return Effect.fail(
          new RunnerError({
            verb: 'spawn',
            refused: true,
            message: `${r.name} carries no task id to ask \`secrets\` for: spawn it through the engine.`,
          }),
        );
      }
      const asked: SecretAsked[] = named.map(([variable, secret]) => ({ variable, secret, value: secrets?.(secret, task) }));
      const decided = secretEnvOf(asked);
      if (decided.kind === 'refused') {
        return Effect.fail(
          new RunnerError({
            verb: 'spawn',
            refused: true,
            message: `${decided.unanswered.map((v) => `\`${v}\``).join(', ')} names a secret the engine gave no value for. Give \`Engine.layer\` a \`secrets\` that answers for it, or take \`secretEnv\` off the task.`,
          }),
        );
      }
      return ops.spawn({ ...r, secretEnv: Object.fromEntries(decided.env.map((g) => [g.variable, g.value])) });
    },
  }) satisfies RunnerOps;
