/**
 * The files of a factory's Secrets, and the one module that knows them: a file a Secret, `<home>/secrets/<factory>/<name>`, its owner's
 * alone (0600, in folders 0700) and written whole, each key with its value, when it was set and by whom. A value is never in the keyspace,
 * its log or its watch, and it is not encrypted here: this door is the seam a keychain or a cipher takes the place of.
 *
 * An Effect service, `SecretDoor`, rooted as the other doors are. Every method answers names and times alone. One key's
 * value is read by `secretValueAt`, which answers the engine as it starts a session (`sessionSecrets`) and which nothing else calls.
 *
 * A write that dies can leave the hidden file `writeWhole` writes beside a Secret's, which holds a value: each write and removal of a
 * Secret removes those of it first, and no listing reads one, since no name of a Secret begins with a dot. A set, read and written in one
 * synchronous act, loses no key to another of this process.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Context, Effect, Layer, Option, Schema } from 'effect';
import { SECRET_NAME } from 'objects';
import { doorOf, rootedDoor, type DoorOf } from '../door/door.store.ts';
import { writesPublished } from '../pace/pace.store.ts';
import { secretFixes } from '../fixes/index.ts';
import { Invalid, NotFound } from '../refusal/refusal.ts';
import { writeWhole } from '../whole-file/whole-file.store.ts';
import { movedKey } from './header-moved.ts';
import { ENGINE_SECRET } from './reference.ts';
import { secretValueRefusal, VALUE_REFUSED } from './value.ts';

/** A key that has a value, when it was set and by whom, null where the file does not say: what the store says of one. */
export type SecretKeySet = { readonly name: string; readonly key: string; readonly setAt: string; readonly setBy: string | null };

/** What a Secret's file holds: each key's value, when it was set and by whom, which a file written before that was kept leaves out. */
const SecretFile = Schema.Record(
  Schema.String,
  Schema.Struct({ value: Schema.String, setAt: Schema.String, setBy: Schema.optionalKey(Schema.String) }),
);
type SecretFile = typeof SecretFile.Type;

/** The prefix of the names a write of a factory's Secrets is published under, for the loops that wait on one. */
export const SECRETS_PREFIX = '/secrets/';

const secretsDir = (home: string) => path.join(home, 'secrets');
const factoryDir = (home: string, factory: string) => path.join(secretsDir(home), factory);
const secretFile = (home: string, factory: string, name: string) => path.join(factoryDir(home, factory), name);

/** The refusal of a name or a key that is none, which says neither back where it could be a value typed in the wrong place. */
const nameRefusal = (field: 'name' | 'key', factory: string) =>
  new Invalid({
    message: `a Secret's ${field} is letters, digits, \`-\`, \`_\` and \`.\`, 128 at most and no dot first, and this one is not. Nothing was written.`,
    details: { kind: 'Secret', causes: [{ reason: 'FieldValueInvalid', field: `params.${field}` }], remedies: secretFixes(factory) },
  });

/** Refuses a name, or a key where one is given, that is no name of a file and of a path. */
const named = (factory: string, name: string, key?: string) => {
  if (!SECRET_NAME.test(name)) throw nameRefusal('name', factory);
  if (key !== undefined && !SECRET_NAME.test(key)) throw nameRefusal('key', factory);
};

/** Whether a read failed since nothing is there, the one failure that says a Secret has no value. */
const isAbsent = (e: unknown) => e instanceof Error && 'code' in e && e.code === 'ENOENT';

/**
 * The refusal of a read of `at` that failed for `e`, by its path and the system's code, never by what it holds: a refusal and no defect,
 * so a pass holds the step that waits on it and goes on with the others.
 */
const unreadRefusal = (at: string, e: unknown, factory: string, name?: string) => {
  const code = e instanceof Error && 'code' in e ? ` (${String(e.code)})` : '';
  const or = name === undefined ? '' : `, or remove the Secret ${name} and set its keys again`;
  return new Invalid({
    message: `${at} cannot be read${code}: make it readable by its owner${or}.`,
    details: { kind: 'Secret', ...(name === undefined ? {} : { name }), remedies: secretFixes(factory, name) },
  });
};

/** What the Secret's file holds, or undefined where there is none; a file that does not read is refused by its path, never by its text. */
const readSecret = (home: string, factory: string, name: string) => {
  const file = secretFile(home, factory, name);
  let text: string;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (e) {
    if (isAbsent(e)) return undefined;
    throw unreadRefusal(file, e, factory, name);
  }
  const read = Option.getOrUndefined(Schema.decodeUnknownOption(Schema.fromJsonString(SecretFile))(text));
  if (read !== undefined) return read;
  throw new Invalid({
    message: `${file} is no Secret this version reads: remove the Secret ${name}, then set its keys again.`,
    details: { kind: 'Secret', name, remedies: secretFixes(factory, name) },
  });
};

/** The names in the folder of a factory's Secrets, none where there is no such folder. */
const namesIn = (home: string, factory: string) => {
  const dir = factoryDir(home, factory);
  try {
    return fs.readdirSync(dir);
  } catch (e) {
    if (isAbsent(e)) return [];
    throw unreadRefusal(dir, e, factory);
  }
};

/** The hidden files a write of the Secret that died left beside it, removed. */
const hiddenSwept = (home: string, factory: string, name: string) => {
  const dir = factoryDir(home, factory);
  for (const left of namesIn(home, factory)) if (left.startsWith(`.${name}.`)) fs.rmSync(path.join(dir, left), { force: true });
};

/** The Secret's file written whole, its owner's alone, or removed where no key is left. */
const written = (home: string, factory: string, name: string, keys: SecretFile) => {
  hiddenSwept(home, factory, name);
  if (Object.keys(keys).length === 0) return void fs.rmSync(secretFile(home, factory, name), { force: true });
  fs.mkdirSync(factoryDir(home, factory), { recursive: true, mode: 0o700 });
  writeWhole(secretFile(home, factory, name), `${JSON.stringify(keys)}\n`, { mode: 0o600 });
};

/** Each key set of one Secret, by its name. */
const keysIn = (home: string, factory: string, name: string) =>
  Object.entries(readSecret(home, factory, name) ?? {})
    .map(([key, { setAt, setBy }]) => ({ name, key, setAt, setBy: setBy ?? null }) satisfies SecretKeySet)
    .sort((a, b) => (a.key < b.key ? -1 : 1));

/**
 * The files of the Secrets kept under the store's root, as the door's layer.
 * @param home The store's root folder.
 */
export const secretFiles = (home: string) => ({
  secrets: {
    /** Each key that has a value of the factory's Secrets, by name, then by key. */
    keys: (factory: string) =>
      namesIn(home, factory)
        .filter((name) => SECRET_NAME.test(name))
        .sort()
        .flatMap((name) => keysIn(home, factory, name)),
    /** Refuses a write `set` would refuse, and writes nothing. */
    judged: (factory: string, name: string, key: string, value: string) => {
      named(factory, name, key);
      const refused = secretValueRefusal({ text: value, bytes: Buffer.byteLength(value) });
      if (refused === null) return;
      throw new Invalid({
        message: `${VALUE_REFUSED[refused]} The value of ${key} of the Secret ${name} is left as it was.`,
        details: {
          kind: 'Secret',
          name,
          causes: [{ reason: value === '' ? 'FieldValueRequired' : 'FieldValueInvalid', field: 'body.value' }],
        },
      });
    },
    /** One key's value set, or replaced, at `at`, by `by` as an audit entry names them, none said where left out. */
    set: (factory: string, name: string, key: string, value: string, at: string, by?: string) => {
      secretFiles(home).secrets.judged(factory, name, key, value);
      const kept = { value, setAt: at, ...(by === undefined ? {} : { setBy: by }) };
      written(home, factory, name, { ...readSecret(home, factory, name), [key]: kept });
    },
    /** One key and its value removed: `NotFound` where it has none. */
    unset: (factory: string, name: string, key: string) => {
      named(factory, name, key);
      const held = readSecret(home, factory, name) ?? {};
      const { [key]: _, ...left } = held;
      if (Object.hasOwn(held, key)) return written(home, factory, name, left);
      throw new NotFound({
        message: `the Secret ${name} of ${factory} has no value under ${key}. Nothing was removed.`,
        details: { kind: 'Secret', name, remedies: secretFixes(factory, name) },
      });
    },
    /** A Secret removed with every value it holds; whether there was one. */
    remove: (factory: string, name: string) => {
      named(factory, name);
      const there = fs.existsSync(secretFile(home, factory, name));
      hiddenSwept(home, factory, name);
      fs.rmSync(secretFile(home, factory, name), { force: true });
      return there;
    },
    /** Every Secret of a factory removed, its folder with them. */
    removeAll: (factory: string) => fs.rmSync(factoryDir(home, factory), { recursive: true, force: true }),
  },
});

/** A header's value an upgrade moves, or only finds the key of: which Secret, the keys it may be given in order, and in which factories. */
export type ValueMoved = {
  readonly factories: readonly string[];
  readonly name: string;
  readonly offered: readonly string[];
  readonly value: string;
  /** Whether the value is kept: written in each factory whose Secret has it under no key yet. */
  readonly keep: boolean;
  /** The time now, which a key written is said to be set at. */
  readonly at: string;
};

/**
 * The key `moved`'s value has in the Secret of each of its factories: the first offered under which none holds another value
 * (`movedKey`), so a key a person set is never written over, and one an upgrade cut short wrote is found again. Written as it is, whatever
 * its size, since the header was sent so; answers the key, and the factories it was written in now. Refused (`Invalid`) where every key
 * offered holds another value, and where a Secret's file does not read.
 * @param home The store's root folder.
 * @param moved The value, where it goes and whether it is kept.
 */
export const valueMoved = (home: string, moved: ValueMoved) => {
  const { factories, name, offered, value, keep, at } = moved;
  const read = factories.map((factory) => ({ factory, keys: readSecret(home, factory, name) ?? {} }));
  const held = read.flatMap(({ keys }) => Object.entries(keys).map(([key, one]) => ({ key, value: one.value })));
  const key = movedKey(offered, held, value);
  if (key === null)
    throw new Invalid({
      message: `the Secret ${name} of ${factories.join(', ')} holds another value under each key a header's could take: remove the ones nothing names, then open the store again.`,
      details: { kind: 'Secret', name },
    });
  const made = keep ? read.filter(({ keys }) => !Object.hasOwn(keys, key)) : [];
  for (const { factory, keys } of made) written(home, factory, name, { ...keys, [key]: { value, setAt: at } });
  return { key, made: made.map(({ factory }) => factory) };
};

/**
 * Whether the engine's secret `secret` is a key of a factory's Secret (`engineSecretOf`).
 * @param secret The name the engine asks by.
 */
export const isFactorySecret = (secret: string) => secret.startsWith(ENGINE_SECRET);

/**
 * The value of the engine's secret `secret` where it names a key of a factory's Secret (`engineSecretOf`) that has one now, else none.
 * The one read of a value: the engine asks it as it starts a session, or takes one up again.
 * @param home The store's root folder.
 * @param secret The name the engine asks by.
 */
export const secretValueAt = (home: string, secret: string) => {
  const [factory, name, key, ...rest] = isFactorySecret(secret) ? secret.slice(ENGINE_SECRET.length).split('/') : [];
  if (!factory || factory.startsWith('.') || name === undefined || key === undefined || rest.length > 0 || !SECRET_NAME.test(name))
    return undefined;
  try {
    const keys = readSecret(home, factory, name);
    return keys !== undefined && Object.hasOwn(keys, key) ? keys[key]?.value : undefined;
  } catch {
    return undefined;
  }
};

/**
 * What a person does where the engine's secret `secret` names a key of a factory's Secret that has no value: the Secret, the key and the
 * command that sets it; undefined for any other name.
 * @param secret The name the engine asked by.
 */
export const secretAbsent = (secret: string) => {
  const [factory, name, key] = isFactorySecret(secret) ? secret.slice(ENGINE_SECRET.length).split('/') : [];
  if (factory === undefined || name === undefined || key === undefined) return undefined;
  return `the Secret ${name} of ${factory} has no value under ${key}: nemia factory secret set ${factory} ${name} ${key}, the value on stdin`;
};

/** The Secret door's shape: the files' methods, each an Effect. */
export type SecretDoorShape = DoorOf<ReturnType<typeof secretFiles>, string>;

/** The door over the files at `home`, each write said to the loops that wait on one. */
const secretsAt = (home: string) => {
  const door = doorOf<ReturnType<typeof secretFiles>, string>(secretFiles(home)).secrets;
  const said = <A, E, R>(factory: string, act: Effect.Effect<A, E, R>) =>
    Effect.tap(act, () => writesPublished([`${SECRETS_PREFIX}${factory}`]));
  return {
    secrets: {
      ...door,
      set: (factory, name, key, value, at, by) => said(factory, door.set(factory, name, key, value, at, by)),
      unset: (factory, name, key) => said(factory, door.unset(factory, name, key)),
      remove: (factory, name) => said(factory, door.remove(factory, name)),
      removeAll: (factory) => said(factory, door.removeAll(factory)),
    },
  } satisfies SecretDoorShape as SecretDoorShape;
};

/** The Secret door, as the service a program yields: a reference whose default is rooted (`rootedDoor`). */
export const SecretDoor = Context.Reference<SecretDoorShape>('agent-orchestrator/SecretDoor', {
  defaultValue: () => rootedDoor(secretsAt, 'Secret door'),
});

/**
 * The Secret door over the files of the store `root`, as a layer: for a program that names its root by the door.
 * @param root The store's root folder.
 */
export const secretDoorAt = (root: string) => Layer.succeed(SecretDoor, secretsAt(root));
