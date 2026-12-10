/**
 * The variables a spawn hands its session from the engine's secrets (agent-runtime, src/harness/secret-env.ts, `secretEnvOf`). A task
 * names each secret variable it wants in `config.secretEnv` (the variable, and the secret's name), and only names: `config` is
 * journalled with the task, and written to the feed. The engine asks its `secrets` for each value at every spawn
 * (`EngineOptions.secrets`), and this decides, from what was answered, whether the session starts with them all or is refused.
 *
 * - `secretEnvOf`: given each variable the task names with its secret and the value the engine's `secrets` answered for it
 *   (`undefined` where it gave none), the variables to lay over the session's environment, or the refusal naming each variable whose
 *   secret was not given.
 *
 * The asking of `secrets` and the spawn are the caller's (`secreted`, src/harness/secret-env.ts).
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** One variable a task names in `config.secretEnv`: its name, the secret's name, and the value the engine's `secrets` answered. */
export type SecretAsked = { readonly variable: string; readonly secret: string; readonly value: string | undefined };

/** One variable the session is handed, and its value. */
export type SecretGiven = { readonly variable: string; readonly value: string };

/**
 * What the spawn does: starts with every variable laid in (`given`), or is refused before anything runs (`refused`), naming each
 * variable whose secret the engine did not give, in the task's order.
 */
export type SecretEnv =
  | { readonly kind: 'given'; readonly env: readonly SecretGiven[] }
  | { readonly kind: 'refused'; readonly unanswered: readonly string[] };

/** Whether `asked` names one variable twice: `config.secretEnv` is a map, so a filing never does. */
const distinct = (asked: readonly SecretAsked[]) => asked.every((a, i) => asked.findIndex((b) => b.variable === a.variable) === i);

const secretEnvSpec = spec<(asked: readonly SecretAsked[]) => SecretEnv>({
  requires: ({ input: [asked] }) => distinct(asked),
  ensures: {
    aSecretNotGivenRefusesTheSpawn: {
      description:
        'A session starts only with every secret its task names: one the engine did not give refuses the spawn, rather than start the session without it',
      condition: ({ input: [asked], output }) => (output.kind === 'refused') === asked.some((a) => a.value === undefined),
    },
    theRefusalNamesEveryVariableLeftUnanswered: {
      description: 'A refusal names each variable whose secret was not given, and no other, so the fix names them all at once',
      condition: ({ input: [asked], output }) =>
        output.kind !== 'refused' ||
        (output.unanswered.every((v) => asked.some((a) => a.variable === v && a.value === undefined)) &&
          asked.every((a) => a.value !== undefined || output.unanswered.includes(a.variable))),
    },
    eachVariableIsHandedItsSecretsValue: {
      description: 'A session that starts is handed each variable its task names, with the value its secret was given, and nothing else',
      condition: ({ input: [asked], output }) =>
        output.kind !== 'given' ||
        (output.env.length === asked.length &&
          output.env.every((g, i) => g.variable === asked[i]?.variable && g.value === asked[i]?.value)),
    },
  },
});

/** `secretEnvOf`'s type, which the code takes: it then imports nothing of tsverify. */
export type SecretEnvOf = Implementation<typeof secretEnvSpec>;
