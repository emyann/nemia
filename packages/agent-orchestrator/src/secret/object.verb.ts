/**
 * A factory's Secrets as objects (`Secret`, from `objects`), each that has a key set or that something names, with which keys are set,
 * when and by whom, and which are awaited and by whom, never a value; and the writes of one: a key set, a key removed, a Secret removed,
 * which answers who still names it. The files are the door's (`secret.store.ts`), the uses `secretUsers`'.
 */
import { Clock, Effect } from 'effect';
import { API_VERSION, type Secret, type SecretKeyStatus, type SecretRemoved } from 'objects';
import type { SecretUse } from '../../contracts/secret-awaited.contract.ts';
import { StoreRoot } from '../config/root.store.ts';
import { factoryOrNone } from '../factory/door/factories.store.ts';
import { factoryFiled } from '../factory/object/factory.verb.ts';
import { secretFixes } from '../fixes/index.ts';
import { NotFound } from '../refusal/refusal.ts';
import { awaitedUses } from './awaited.ts';
import { SecretDoor, type SecretKeySet } from './secret.store.ts';
import { secretUsers } from './users.verb.ts';

/** The keys of the Secret `name`, each set or named, by name. */
const keysOf = (name: string, set: readonly SecretKeySet[], uses: readonly SecretUse[]) => {
  const mine = set.filter((one) => one.name === name);
  const named = uses.filter((one) => one.name === name);
  return [...new Set([...mine, ...named].map(({ key }) => key))].sort().map((key) => {
    const held = mine.find((one) => one.key === key);
    const usedBy = named.filter((one) => one.key === key).map(({ by }) => by);
    return { key, setAt: held?.setAt ?? null, setBy: held?.setBy ?? null, usedBy } satisfies SecretKeyStatus;
  });
};

/** What a factory's Secrets read as now: when the factory was filed, the keys set and the uses. */
const secretsNow = Effect.fnUntraced(function* (factory: string) {
  const { factory: filed } = yield* factoryFiled(yield* StoreRoot, factory);
  const set = yield* (yield* SecretDoor).secrets.keys(factory);
  return { filedAt: filed.metadata.creationTimestamp, set, uses: yield* secretUsers(factory) };
});

/** The Secret `name` of `factory` as an object, dated by its oldest value, or by its factory while it has none. */
const secretOf = (factory: string, name: string, { filedAt, set, uses }: Effect.Success<ReturnType<typeof secretsNow>>) => {
  const keys = keysOf(name, set, uses);
  const dates = keys.flatMap(({ setAt }) => (setAt === null ? [] : [setAt])).sort();
  return {
    apiVersion: API_VERSION,
    kind: 'Secret',
    metadata: { name, namespace: factory, creationTimestamp: dates[0] ?? filedAt, resourceVersion: '' },
    status: { keys },
  } satisfies Secret;
};

/**
 * Every Secret of a factory that has a key set or that something names, by name.
 * @param factory The factory's name, `default` among them.
 */
export const secretObjects = Effect.fn('secretObjects')(function* (factory: string) {
  const now = yield* secretsNow(factory);
  const names = [...new Set([...now.set, ...now.uses].map(({ name }) => name))].sort();
  return names.map((name) => secretOf(factory, name, now));
});

/** The refusal of a Secret that has no key set and that nothing names. */
const noSecret = (factory: string, name: string) =>
  new NotFound({
    message: `${factory} has no Secret ${name}: no key of it is set, and nothing names it.`,
    details: { kind: 'Secret', name, remedies: secretFixes(factory, name) },
  });

/**
 * One Secret of a factory; `NotFound` where no key of it is set and nothing names it.
 * @param factory The factory's name, `default` among them.
 * @param name The Secret's name.
 */
export const secretObject = Effect.fn('secretObject')(function* (factory: string, name: string) {
  const secret = secretOf(factory, name, yield* secretsNow(factory));
  return secret.status.keys.length > 0 ? secret : yield* Effect.fail(noSecret(factory, name));
});

/** A key of a factory's Secret, and the value a write gives it. */
export type SecretKeyGiven = { readonly factory: string; readonly name: string; readonly key: string; readonly value: string };

/**
 * One key's value set, or replaced, and the Secret as it reads after. Refused, never repeating the value, as `secretValueRefusal` judges.
 * @param given The factory, the Secret, the key and the value.
 * @param dryRun Whether every check runs and nothing is written, the answer the Secret as it stands.
 * @param by Who sets it, as an audit entry names them.
 */
export const setSecretKey = Effect.fn('setSecretKey')(function* (given: SecretKeyGiven, dryRun: boolean, by: string) {
  const { factory, name, key, value } = given;
  yield* factoryFiled(yield* StoreRoot, factory);
  const { secrets } = yield* SecretDoor;
  if (dryRun) yield* secrets.judged(factory, name, key, value);
  else yield* secrets.set(factory, name, key, value, new Date(yield* Clock.currentTimeMillis).toISOString(), by);
  return secretOf(factory, name, yield* secretsNow(factory));
});

/**
 * One key of a Secret removed with its value, and the Secret as it reads after; `NotFound` where the key has none.
 * @param factory The factory's name, `default` among them.
 * @param name The Secret's name.
 * @param key The key's.
 */
export const unsetSecretKey = Effect.fn('unsetSecretKey')(function* (factory: string, name: string, key: string) {
  yield* factoryFiled(yield* StoreRoot, factory);
  yield* (yield* SecretDoor).secrets.unset(factory, name, key);
  return secretOf(factory, name, yield* secretsNow(factory));
});

/**
 * A Secret removed with every value it holds, and each key of it something still names, which waits until it is set again. `NotFound` where
 * it holds no value.
 * @param factory The factory's name, `default` among them.
 * @param name The Secret's name.
 */
export const removeSecret = Effect.fn('removeSecret')(function* (factory: string, name: string) {
  yield* factoryFiled(yield* StoreRoot, factory);
  const uses = awaitedUses([], yield* secretUsers(factory));
  if (!(yield* (yield* SecretDoor).secrets.remove(factory, name))) return yield* Effect.fail(noSecret(factory, name));
  return { name, namespace: factory, awaited: keysOf(name, [], uses) } satisfies SecretRemoved;
});

/**
 * The Secrets kept under the name `factory` removed, where no factory has it: asked just before one is filed. Nothing where a factory has
 * the name now, or where that could not be read, which the filing itself refuses.
 * @param factory The name about to be filed.
 */
export const leftSecretsCleared = Effect.fn('leftSecretsCleared')(function* (factory: string) {
  const there = yield* Effect.match(factoryOrNone(factory), {
    onSuccess: () => true,
    onFailure: (refused) => refused._tag !== 'NotFound',
  });
  if (!there) yield* (yield* SecretDoor).secrets.removeAll(factory);
});
