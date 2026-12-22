/**
 * What the general verbs' specs share (`commands-general.ts`, `commands-general-get.ts`, `edit`'s in `commands-client.ts`): the word that
 * names a resource, `-n`, the refusals of a word none takes, and that of a value that reads as a flag. Pure.
 */
import type { Args, Flag, Positional, Spec } from './command.ts';

/** The resource, as `<resource>` or `<resource>/<name>`: the port's `resource`, and its `name` where the slash gives it. */
export const RESOURCE_WORD = {
  key: 'resource',
  takes: 'required',
  kind: 'name',
  port: { keys: ['resource', 'name'] },
} as const satisfies Positional;

/** What a value flag of `verb` takes, as its refusal of none says it. */
const takesValue = (verb: string, flag: string, what: string) =>
  `nemia ${verb}: ${flag} takes ${what} after it; see \`nemia ${verb} --help\``;

/**
 * A value flag of a general verb, taken once.
 * @param verb The verb the flag is of, named in its refusals.
 * @param flag The flag as typed.
 * @param key The argument its value goes under.
 * @param what What it takes, as its refusal of none says it: a value where it is left out.
 */
export const onceFlag = (verb: string, flag: string, key: string, what = 'a value') =>
  ({
    flag,
    kind: 'text',
    key,
    takes: takesValue(verb, flag, what),
    twice: `nemia ${verb} takes ${flag} once; see \`nemia ${verb} --help\``,
  }) satisfies Flag;

/**
 * A value flag of a general verb given again for another value.
 * @param verb The verb the flag is of, named in its refusal.
 * @param flag The flag as typed.
 * @param key The argument its values go under.
 */
export const manyFlag = (verb: string, flag: string, key: string) =>
  ({ flag, kind: 'text', key, many: true, takes: takesValue(verb, flag, 'a value') }) satisfies Flag;

/**
 * `-n` and `--namespace` of a general verb.
 * @param verb The verb they are of, named in their refusals.
 */
export const namespaceFlags = (verb: string) =>
  ['-n', '--namespace'].map((flag) => onceFlag(verb, flag, 'namespace', 'a namespace')) satisfies readonly Flag[];

/**
 * The refusals of a general verb's spec: a word it does not take, a flag it has none of said as one even before the resource is, no
 * resource named, and a value given apart that is one of its own flags, so `-n -A` is a namespace left out.
 * @param verb The verb the refusals name.
 */
export const generalUnknown = (verb: string) =>
  ({
    unknown: (arg) =>
      arg.startsWith('-')
        ? `nemia ${verb}: ${arg} is no option of ${verb}, or is given twice; see \`nemia ${verb} --help\``
        : `nemia ${verb}: ${arg} is one word too many: name one resource and what is after it, \`nemia ${verb} <resource>/<name>\`; see \`nemia ${verb} --help\``,
    missing: `nemia ${verb}: name a resource, \`nemia ${verb} <resource>/<name>\`; the resources are in \`nemia explain\``,
    flagFirst: true,
    apart: (_value, flag) => takesValue(verb, flag, 'a value'),
  }) satisfies Pick<Spec, 'unknown' | 'missing' | 'flagFirst' | 'apart'>;

/**
 * The refusal of a general verb's arguments where one starts with a dash, or null: a flag's value that does reads as the value left out,
 * and a word that does as an option the verb has not.
 * @param spec The verb's spec.
 * @param args The arguments parsed by it.
 */
export function dashedRefusal(spec: Spec, args: Args) {
  const dashed = (key: string | undefined) => {
    const value = key === undefined ? undefined : args[key];
    return (Array.isArray(value) ? value : [value]).find((one) => typeof one === 'string' && one.startsWith('-'));
  };
  const flag = spec.flags.find((one) => one.kind === 'text' && dashed(one.key) !== undefined);
  if (flag !== undefined) return flag.takes ?? spec.unknown(flag.flag);
  const word = spec.positionals.map((one) => dashed(one.key)).find((one) => one !== undefined);
  return word === undefined ? null : spec.unknown(String(word));
}
