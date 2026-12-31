/**
 * `nemia factory secret set` and `unset`: a key's value read from stdin and sent, or a key removed. The value is taken from stdin alone,
 * never a flag or an argument, which the shell's history and every user of the machine could read, and no line printed repeats it.
 */
import { isUtf8 } from 'node:buffer';
import fs from 'node:fs';
import { FACTORY_SECRET_SET_WORDS, FACTORY_SECRET_UNSET_WORDS, type Args, type Secret } from 'objects';
import { asked } from '../../objects.ts';
import { Refused } from '../../refused.ts';
import { said, textArg } from '../requests.ts';

/** The factory, the Secret and the key typed. */
const typedKey = (args: Args) => ({
  namespace: textArg(args, 'factory') ?? '',
  name: textArg(args, 'secret') ?? '',
  key: textArg(args, 'key') ?? '',
});

/** What names `key` of `secret`, said as each server, step, check or program and the variable it is given as; '' where nothing does. */
const usersOf = (secret: Secret, key: string) =>
  (secret.status.keys.find((one) => one.key === key)?.usedBy ?? []).map(({ name, as }) => `${name} as ${as}`).join(', ');

/** For each program `key` of `secret` is given to, the command that starts it again: one that runs holds the value it started with. */
const restartsOf = (secret: Secret, key: string) => {
  const programs = (secret.status.keys.find((one) => one.key === key)?.usedBy ?? []).filter(({ kind }) => kind === 'Program');
  return [...new Set(programs.map(({ name }) => name))].map(
    (name) =>
      `the program ${name} takes it when it starts: nemia programs restart ${secret.metadata.namespace} ${name}, where it runs already`,
  );
};

/** The value stdin holds, one trailing line break left out; refused at a terminal, where it would be shown as it is typed. */
const valueGiven = ({ namespace, name, key }: ReturnType<typeof typedKey>) => {
  const command = `nemia factory secret set ${namespace} ${name} ${key}`;
  if (process.stdin.isTTY)
    throw new Refused(
      `${command} takes the value on stdin, so it is on no screen and in no history: ${command} < <file>, or printf %s "$TOKEN" | ${command}`,
    );
  const bytes = fs.readFileSync(0);
  if (!isUtf8(bytes))
    throw new Refused(
      `${command} takes a value that is text, and stdin holds bytes that are none: give it as base64, say. Nothing was set.`,
    );
  return bytes.toString('utf8').replace(/\r?\n$/, '');
};

/**
 * `nemia factory secret set <factory> <secret> <key>`'s runner: the key set to what stdin holds.
 * @param args The words typed after the command's name, parsed against its words (`parseArgv`).
 */
export async function factorySecretSet(args: Args) {
  const params = typedKey(args);
  const value = valueGiven(params);
  const secret = await asked(FACTORY_SECRET_SET_WORDS.name, (c) => c.secrets.setKey({ params, query: {}, payload: { value } }));
  const users = usersOf(secret, params.key);
  said([
    `${params.name}/${params.key} of ${params.namespace} is set${users === '' ? '' : `, given to ${users}`}`,
    ...restartsOf(secret, params.key),
  ]);
  return 0;
}

/**
 * `nemia factory secret unset <factory> <secret> <key>`'s runner: the key removed with its value.
 * @param args The words typed after the command's name, parsed against its words (`parseArgv`).
 */
export async function factorySecretUnset(args: Args) {
  const params = typedKey(args);
  const secret = await asked(FACTORY_SECRET_UNSET_WORDS.name, (c) => c.secrets.unsetKey({ params }));
  const users = usersOf(secret, params.key);
  said([
    `${params.name}/${params.key} of ${params.namespace} is removed${users === '' ? '' : `, and ${users} waits until it is set again`}`,
  ]);
  return 0;
}
