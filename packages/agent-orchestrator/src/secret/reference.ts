/**
 * A key of a Secret as a definition names it, `{ valueFrom: { secretKeyRef: { name, key } } }`: the one reader of it for a server's
 * environment, a step's, a check's and a command's, and the name the engine knows its value by. Pure, and a leaf: it loads no module, so
 * the entries a pure reader takes load none by it (`SECRET_NAME` is objects' pattern written again, held equal by
 * `src/secret/reference.test.ts`).
 */
import type { EnvValue, SecretKeyRef } from 'objects';

/** What a Secret's name and a key's are made of, as objects' `SECRET_NAME` says it. */
export const REFERENCE_NAME = /^[A-Za-z0-9_-][A-Za-z0-9._-]{0,127}$/;

/** The prefix of every engine secret that is a key of a factory's Secret. */
export const ENGINE_SECRET = 'secret/';

/** The variables of a step, of a check or of a server, by name: each a plain text, or a key of a Secret. */
export type EnvNamed = Readonly<Record<string, EnvValue>>;

const isMap = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** What `value` holds under `key`, where it is a map of that key alone. */
const alone = (value: unknown, key: string) => (isMap(value) && Object.keys(value).length === 1 ? value[key] : undefined);

/**
 * The Secret and the key a value is written to name, whatever text either is, an expression a load has not filled among them, or
 * undefined for a value that names none: `{ valueFrom: { secretKeyRef: { name, key } } }` and nothing beside it, so no key of a write is
 * dropped unread.
 * @param value The value of one variable, of any shape.
 */
export const secretRefWritten = (value: unknown) => {
  const ref = alone(alone(value, 'valueFrom'), 'secretKeyRef');
  if (!isMap(ref) || Object.keys(ref).length !== 2) return undefined;
  const { name, key } = ref;
  return typeof name === 'string' && typeof key === 'string' ? ({ name, key } satisfies SecretKeyRef) : undefined;
};

/**
 * The key of a Secret a value of an environment names, or undefined for one that names none, its name or its key's that no Secret has
 * included.
 * @param value The value of one variable, of any shape.
 */
export const secretRefOf = (value: unknown) => {
  const ref = secretRefWritten(value);
  return ref !== undefined && REFERENCE_NAME.test(ref.name) && REFERENCE_NAME.test(ref.key) ? ref : undefined;
};

/** A variable of an environment that is given from a Secret: its name, the Secret's and the key's. */
export type SecretVariable = SecretKeyRef & { readonly as: string };

/**
 * Each variable of the environment `env` that names a key of a Secret, by the variable's name.
 * @param env An environment, as a record holds it or as a write sends it; undefined for none.
 * @param read How a value is read: as a key a Secret can have where left out, or as it is written (`secretRefWritten`).
 */
export const secretsNamed = (env: unknown, read: (value: unknown) => SecretKeyRef | undefined = secretRefOf) =>
  Object.entries(isMap(env) ? env : {})
    .flatMap(([as, value]) => {
      const ref = read(value);
      return ref === undefined ? [] : [{ ...ref, as } satisfies SecretVariable];
    })
    .sort((a, b) => (a.as < b.as ? -1 : 1));

/**
 * The engine's name of a factory's key, which a task names and the store answers at each spawn (`secretValueAt`).
 * @param factory The factory's name, `default` among them.
 * @param ref The Secret's name and the key's.
 */
export const engineSecretOf = (factory: string, ref: { readonly name: string; readonly key: string }) =>
  `${ENGINE_SECRET}${factory}/${ref.name}/${ref.key}`;

/**
 * An environment as a process is filed it: its plain texts (`env`), and each variable that names a key of a Secret by the engine's name of
 * it (`secretEnv`), never a value.
 * @param factory The run's factory, whose Secrets are named.
 * @param env The variables of the step, the check or the command; undefined for none.
 */
export const secretEnvOf = (factory: string, env: EnvNamed | undefined) => ({
  env: Object.fromEntries(Object.entries(env ?? {}).flatMap(([name, value]) => (typeof value === 'string' ? [[name, value]] : []))),
  secretEnv: Object.fromEntries(secretsNamed(env).map((named) => [named.as, engineSecretOf(factory, named)])),
});
