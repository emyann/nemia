/**
 * `nemia delete <resource>/<name>... [-n <namespace>]`: each object removed through its kind's own delete (`KIND_CALLS`), as `kubectl
 * delete` does: a card dropped without starting it, a subscription taken away, a factory's part taken back, a run forgotten whole. A
 * resource whose kind has no delete here is refused, naming `nemia explain` for what it takes. Each object is judged on its own, a line
 * each, and once every one has had its say the verb exits 2 naming those left, or 1 where one failed otherwise.
 */
import { Effect } from 'effect';
import { DEFAULT_NAMESPACE, NotFound } from 'objects';
import { asked } from '../objects.ts';
import { Refused } from '../refused.ts';
import { forgottenLine } from '../commands/runs/forgotten.ts';
import { namespaceOf, oneNamed } from './one.ts';

const DELETE_HELP = `nemia delete <resource>/<name> [<name>...] [-n <namespace>] [--delete-branches [--force-unmerged]]

Remove objects of a resource the api serves, by their names: a card dropped without starting it, a subscription taken away, a factory's
volume, schedule, trigger, hire or MCP server taken back, a library agent, skill or workflow removed, a factory removed with its
instruction and rules, a run forgotten whole. \`nemia explain <resource>\` says what a resource takes.

  -n, --namespace <namespace>  the namespace (a factory) the object is in; where none is typed, the one it is read in by its name
  --delete-branches            runs only: delete the run's branches merged into its base too
  --force-unmerged             runs only, beside --delete-branches: delete the unmerged ones too, with their work
`;

const SWITCHES = ['--delete-branches', '--force-unmerged'];

/** What the api answers of a delete, said: a run forgotten has its own line, the rest the resource and name. */
const lineOf = (resource: string, name: string, answer: unknown) => {
  if (resource !== 'runs' || typeof answer !== 'object' || answer === null) return `${resource}/${name} deleted`;
  if ('missing' in answer)
    return String(answer.missing).startsWith(`${name}  `) ? String(answer.missing) : `${name}  ${String(answer.missing)}`;
  return 'id' in answer ? forgottenLine(answer as Parameters<typeof forgottenLine>[0]) : `${resource}/${name} deleted`;
};

/** What a run's branch switches refuse where they are given: another kind, or a forced one beside no `--delete-branches`. */
function switchesRefusal(kind: string, flags: { deleteBranches: boolean; forceUnmerged: boolean }) {
  if ((flags.deleteBranches || flags.forceUnmerged) && kind !== 'Run')
    return 'nemia delete: --delete-branches and --force-unmerged are for runs: `nemia delete runs/<id> --delete-branches`';
  if (flags.forceUnmerged && !flags.deleteBranches)
    return 'nemia delete: --force-unmerged goes beside --delete-branches: `nemia delete runs/<id> --delete-branches --force-unmerged`';
  return undefined;
}

/**
 * `nemia delete`, on the words after `delete`: answers the exit code, or throws its refusal.
 * @param args The words typed after `delete`: the resource and the objects' names, `-n`, and a run's branch switches.
 */
export async function remove(args: readonly string[]) {
  if (args.includes('--help') || args.includes('-h')) {
    process.stdout.write(DELETE_HELP);
    return 0;
  }
  const one = await oneNamed('delete', args, SWITCHES);
  const flags = {
    deleteBranches: one.rest.includes('--delete-branches'),
    forceUnmerged: one.rest.includes('--force-unmerged'),
  };
  const names = [one.name, ...one.rest.filter((word) => !SWITCHES.includes(word))];
  const { resource } = one;
  const wrong = switchesRefusal(resource.kind, flags);
  if (wrong !== undefined) throw new Refused(wrong);
  const left: string[] = [];
  let failed = false;
  for (const name of names) {
    try {
      process.stdout.write(`${await deletion(one, name, flags)}\n`);
    } catch (err) {
      if (names.length === 1) throw err;
      process.stdout.write(`${resource.name}/${name}  not deleted: ${wordsOf(err)}\n`);
      left.push(name);
      if (!(err instanceof Refused)) failed = true;
    }
  }
  if (left.length) throw new Refused(`nemia delete: ${left.join(', ')} not deleted — each line above says why.`, failed ? 1 : 2);
  return 0;
}

/** The words of an error. */
const wordsOf = (err: unknown) => (err instanceof Error ? err.message : String(err));

/** The line of `name` of `one`'s resource deleted through its kind's own delete, or the refusal of a kind that has none. */
async function deletion(
  one: Awaited<ReturnType<typeof oneNamed>>,
  name: string,
  flags: { deleteBranches: boolean; forceUnmerged: boolean },
) {
  const { resource, calls } = one;
  const namespace = await spaceOf(one, name);
  const call = resource.namespaced ? calls.delete?.in?.(namespace, name, flags) : calls.delete?.all?.(name, flags);
  if (call === undefined)
    throw new Refused(`nemia delete: ${resource.name} are not deleted by delete: see \`nemia explain ${resource.name}\``);
  return lineOf(resource.name, name, await asked('delete', call));
}

/** The namespace of `name` among `one`'s: where the store has no record of it, the default one, which the delete then answers for. */
async function spaceOf(one: Awaited<ReturnType<typeof oneNamed>>, name: string) {
  const read = one.resource.namespaced && one.namespace === undefined ? one.calls.get.all?.(name) : undefined;
  if (read === undefined) return namespaceOf('delete', { ...one, name });
  return asked('delete', (c) =>
    read(c).pipe(
      Effect.map((found) => found.metadata.namespace ?? DEFAULT_NAMESPACE),
      Effect.catchIf(
        (err): err is NotFound => err instanceof NotFound,
        () => Effect.succeed(DEFAULT_NAMESPACE),
      ),
    ),
  );
}
