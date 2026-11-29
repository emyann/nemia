/**
 * What `nemia delete`, `label` and `copy` share, the verbs that act on one object of a kind by its name: the words typed read as the
 * resource (`<resource>/<name>` or `<resource> <name>`), `-n <namespace>` and the rest as the verb's own; the resource resolved among
 * those discovery lists (`resourceFor`) and the kind's call found in its table (`KIND_CALLS`), in the namespace `-n` names, else the one
 * the object is read in across namespaces by its store-wide name (the Run, the Card), else `default`, as `nemia get` reads one.
 */
import { type APIResource, DEFAULT_NAMESPACE } from 'objects';
import { asked, discovered, resourceFor } from '../objects.ts';
import { Refused } from '../refused.ts';
import { KIND_CALLS, type KindCalls } from './kinds.ts';

/** What a verb on one object was typed: the resource, the object's name, the namespace `-n` named, and the verb's own words. */
type One = {
  readonly resource: APIResource;
  readonly calls: KindCalls;
  readonly name: string;
  readonly namespace: string | undefined;
  readonly rest: readonly string[];
};

/** The value of the option at `at` in `args`, refused where none follows it. */
const valueAfter = (verb: string, args: readonly string[], at: number) => {
  const value = args[at + 1];
  if (value === undefined || value.startsWith('-'))
    throw new Refused(`nemia ${verb}: ${args[at]} takes a namespace after it; see \`nemia ${verb} --help\``);
  return value;
};

/** Whether `arg` is an option no verb of these takes: it begins with a dash and is no edit (`key-`) a label takes. */
const isStray = (arg: string, switches: readonly string[]) =>
  arg.startsWith('-') && arg.length > 1 && !arg.endsWith('-') && !switches.includes(arg);

/**
 * The words of `args` that are no option, in order, the namespace `-n` names, and each switch of `switches` typed: the words are the
 * resource and the object's name, then the verb's own.
 * @param verb The verb typed, named in a refusal.
 * @param args The words typed after the verb.
 * @param switches The options the verb takes that take no value.
 */
function wordsOf(verb: string, args: readonly string[], switches: readonly string[]) {
  const words: string[] = [];
  let namespace: string | undefined;
  for (let at = 0; at < args.length; at++) {
    const arg = args[at] ?? '';
    if (arg === '-n' || arg === '--namespace') namespace = valueAfter(verb, args, at++);
    else if (isStray(arg, switches)) throw new Refused(`nemia ${verb}: ${arg} is no option of ${verb}; see \`nemia ${verb} --help\``);
    else words.push(arg);
  }
  return { words, namespace };
}

/**
 * The resource and the object `args` name, for the verb `verb`: the first word `<resource>/<name>`, or `<resource>` and then `<name>`; the
 * words after them are `rest`, the verb's own, each switch of `switches` among them.
 * @param verb The verb typed, named in a refusal.
 * @param args The words typed after the verb.
 * @param switches The options the verb takes that take no value, which stay among `rest`.
 */
export async function oneNamed(verb: string, args: readonly string[], switches: readonly string[] = []) {
  const { words, namespace } = wordsOf(verb, args, switches);
  const [first = '', ...after] = words;
  const [word = '', slashed, ...deeper] = first.split('/');
  const [second, ...tail] = after;
  const name = slashed ?? second;
  const rest = slashed === undefined ? tail : after;
  if (word === '' || name === undefined || deeper.length)
    throw new Refused(
      `nemia ${verb}: name a resource and an object, \`nemia ${verb} <resource>/<name>\`; the resources are in \`nemia explain\``,
    );
  const resource = resourceFor(verb, await discovered(verb), word);
  return { resource, calls: KIND_CALLS[resource.kind], name, namespace, rest } satisfies One;
}

/**
 * The namespace `one`'s object is in: the one `-n` named, none for a kind no namespace holds, else the namespace the object says it is in,
 * read across namespaces by its store-wide name where the api reads it so, else `default`.
 * @param verb The verb typed, named in a refusal.
 * @param one What was typed.
 */
export async function namespaceOf(verb: string, one: One) {
  if (!one.resource.namespaced) return DEFAULT_NAMESPACE;
  if (one.namespace !== undefined) return one.namespace;
  const read = one.calls.get.all?.(one.name);
  return read === undefined ? DEFAULT_NAMESPACE : ((await asked(verb, read)).metadata.namespace ?? DEFAULT_NAMESPACE);
}
