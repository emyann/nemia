/**
 * The runner of `nemia factory move`: a factory read whole from the store one context names (`--from`, the context in use where none is
 * typed) and filed on the store another names (`--to`), each daemon asked by its own context: the export of the one uploaded as it was
 * answered to the other's files, in `default`, since the factory is not there yet, then named by its id to the other's import. Neither
 * daemon is asked to write the other, and nothing of the source is removed: the lines it prints end on the trust to give the factory there
 * and, once it runs there, its removal here.
 *
 * A context is judged as every command's is (`contextOf` over the client's config), refused naming `nemia config get-contexts` where the
 * config holds none of its name, and where the two name one store. A `--volume` is split at its first `=`, the value sent as the
 * target's machine reads it (`repoSent` under the target's context: a git URL as typed, a folder by its whole path).
 */
import { type Args, DEFAULT_NAMESPACE, type FactoryExport, type FactoryImported, uploadBoundMs } from 'objects';
import { CONTEXT_VARIABLE, configRead, contextOf, inUse, unheld } from '../../context.ts';
import { asked } from '../../objects.ts';
import { Refused } from '../../refused.ts';
import { listArg, said, textArg } from '../requests.ts';
import { repoSent, textOf } from './lines.ts';

/** The command a person types next, under the context `context`. */
const under = (context: string, command: string) => `${CONTEXT_VARIABLE}=${context} ${command}`;

/** `env` with the context `name` in use, which the config holds; refused naming `nemia config get-contexts` where it holds none. */
function envOf(name: string, env: NodeJS.ProcessEnv) {
  if (contextOf(configRead(env), name).kind === 'refused') throw unheld(name);
  return { ...env, [CONTEXT_VARIABLE]: name };
}

/**
 * The `<name>=<value>` words of `--volume`, by their name, each value sent as `sent` makes it; the objects' check has refused one with
 * no `=`.
 */
function volumesOf(args: Args, sent: (value: string) => string) {
  const words = listArg(args, 'volumes');
  if (!words.length) return undefined;
  return Object.fromEntries(
    words.map((word) => {
      const at = word.indexOf('=');
      return [word.slice(0, at), sent(word.slice(at + 1))];
    }),
  );
}

/**
 * What `nemia factory move` says of a move from `from` to `to`: what was filed, cloned, mounted and moved, then what to type next.
 * @param from The context of the store the factory was moved from.
 * @param to The context of the store it was moved to.
 * @param exp The export read of `from`'s store: the cards left there and what stays.
 * @param filed What the import into `to`'s store answers: the file, the repositories, volumes and cards, and the places left untrusted.
 */
function movedLines(from: string, to: string, exp: FactoryExport, filed: FactoryImported) {
  const cloned = new Set(filed.cloned);
  return [
    `${filed.name}: moved from ${from} to ${to}`,
    `filed: ${filed.file}`,
    `repositories: ${filed.repos.join(', ')}`,
    ...(filed.cloned.length ? [`cloned: ${[...cloned].join(', ')}`] : []),
    ...filed.volumes.map((v) => `volume ${v.name}: ${v.path}`),
    ...(filed.cards.length ? ['cards moved:', ...filed.cards.map((c) => `  ${c.name} ← ${c.was}`)] : []),
    ...(exp.left.length ? [`cards left on ${from}:`, ...exp.left.map((c) => `  ${c.name}: ${c.why}`)] : []),
    ...(exp.stays.length ? [`stays on ${from}: ${exp.stays.join(', ')}`] : []),
    'next:',
    `  trust its places there, which the move left untrusted (${filed.untrusted.join(', ')}):`,
    `    ${under(to, `nemia factory trust ${filed.name}`)}`,
    `  once it runs there, remove it here:`,
    `    ${under(from, `nemia delete factories/${filed.name}`)}`,
  ];
}

/**
 * `nemia factory move`: the factory exported from `--from`'s store and imported into `--to`'s, never trusted there.
 * @param args The words typed after the command's name, parsed against its words (`parseArgv`).
 * @param env The environment whose contexts name both stores; this process's by default.
 */
export async function factoryMove(args: Args, env: NodeJS.ProcessEnv = process.env) {
  const name = textOf(args, 'name');
  const to = textOf(args, 'to');
  const from = textArg(args, 'from') ?? inUse(env);
  const [fromEnv, toEnv] = [envOf(from, env), envOf(to, env)];
  if (from === to)
    throw new Refused(
      `nemia factory move takes two stores, and --to names ${to}, the context in use: give --from the store it is in, or --to another (nemia config get-contexts).`,
    );
  const cards = textArg(args, 'cards');
  const query = cards === 'follow' || cards === 'stay' ? { cards } : {};
  const exp = await asked('factory move', (c) => c.factories.export({ params: { name }, query }), fromEnv);
  const volumes = volumesOf(args, (value) => repoSent(value, toEnv));
  const text = new Blob([JSON.stringify(exp)], { type: 'application/json' });
  const form = new FormData();
  form.append('file', text, `${exp.name}.json`);
  const upload = { params: { namespace: DEFAULT_NAMESPACE }, query: {}, payload: form };
  const sent = await asked('factory move', (c) => c.files.upload(upload), toEnv, uploadBoundMs(text.size));
  const payload = { file: sent.id, from, ...(volumes === undefined ? {} : { volumes }) };
  const filed = await asked('factory move', (c) => c.factories.import({ params: { name: exp.name }, payload }), toEnv);
  said(movedLines(from, to, exp, filed));
  return 0;
}
