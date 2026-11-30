/**
 * `nemia delete <resource>/<name> [-n <namespace>]`: one object removed through its kind's own delete (`KIND_CALLS`), as `kubectl delete`
 * does: a card dropped without starting it, a subscription taken away. A resource whose kind has no delete here is refused, naming
 * `nemia explain` for what it takes.
 */
import { asked } from '../objects.ts';
import { Refused } from '../refused.ts';
import { namespaceOf, oneNamed } from './one.ts';

const DELETE_HELP = `nemia delete <resource>/<name> [-n <namespace>]

Remove one object of a resource the api serves, by its name: a card dropped without starting it, a subscription taken away. \`nemia explain
<resource>\` says what a resource takes.

  -n, --namespace <namespace>  the namespace (a factory) the object is in; where none is typed, the one it is read in by its name
`;

/**
 * `nemia delete`, on the words after `delete`: answers the exit code, or throws its refusal.
 * @param args The words typed after `delete`: the resource and the object's name, and `-n`.
 */
export async function remove(args: readonly string[]) {
  if (args.includes('--help') || args.includes('-h')) {
    process.stdout.write(DELETE_HELP);
    return 0;
  }
  const one = await oneNamed('delete', args);
  if (one.rest.length)
    throw new Refused(`nemia delete: ${one.rest[0]} is a second word: \`nemia delete <resource>/<name>\`, once per object`);
  const { resource, calls, name } = one;
  const namespace = await namespaceOf('delete', one);
  const call = resource.namespaced ? calls.delete?.in?.(namespace, name) : calls.delete?.all?.(name);
  if (call === undefined)
    throw new Refused(
      `nemia delete: ${resource.name} are removed by their own verb, not by delete: see \`nemia explain ${resource.name}\``,
    );
  await asked('delete', call);
  process.stdout.write(`${resource.name}/${name} deleted\n`);
  return 0;
}
