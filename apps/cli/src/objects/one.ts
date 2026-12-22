/**
 * What `nemia delete`, `label`, `copy` and `edit` share, the verbs that act on one object of a kind by its name: the arguments its spec
 * parsed read as the resource (`<resource>/<name>` or `<resource> <name>`), the namespace and the rest as the verb's own; the resource
 * resolved among those discovery lists (`resourceFor`) and the kind's call found in its table (`KIND_CALLS`), in the namespace `-n` names,
 * else the one the object is read in across namespaces by its store-wide name (the Run, the Card), else `default`, as `nemia get` reads
 * one.
 */
import { type APIResource, type Args, DEFAULT_NAMESPACE } from 'objects';
import { listArg, textArg } from '../commands/requests.ts';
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

/**
 * The resource and the object `args` name, for the verb `verb`: the resource typed as `<resource>/<name>`, or `<resource>` and then
 * `<name>`; the words after them are `rest`, the verb's own.
 * @param verb The verb typed, named in a refusal.
 * @param args The arguments parsed by the verb's spec: `resource`, the words after it as `name`, `names` or `labels`, and `namespace`.
 */
export async function oneNamed(verb: string, args: Args) {
  const after = ['name', 'names', 'labels'].flatMap((key) => listArg(args, key));
  const namespace = textArg(args, 'namespace');
  const [word = '', slashed, ...deeper] = (textArg(args, 'resource') ?? '').split('/');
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
