/**
 * `nemia delete <resource>/<name>... [-n <namespace>]`: each object removed through its kind's own delete (`KIND_CALLS`), as `kubectl
 * delete` does: a card dropped without starting it, a subscription taken away, a factory's part taken back, a run forgotten whole. A
 * resource whose kind has no delete here is refused, naming `nemia explain` for what it takes. Each object is judged on its own, a line
 * each, and once every one has had its say the verb exits 2 naming those left, or 1 where one failed otherwise.
 */
import { Effect } from 'effect';
import {
  DEFAULT_NAMESPACE,
  DELETE_WORDS,
  deletedKindOf,
  deleteSwitchesOf,
  type FactoryDeletion,
  NotFound,
  PRODUCT_FATES,
  type SecretRemoved,
} from 'objects';
import { asked } from '../objects.ts';
import { Refused } from '../refused.ts';
import { forgottenLine } from '../commands/runs/forgotten.ts';
import { switchArg, textArg } from '../commands/requests.ts';
import { deletedFactory, deletedFactoryLine } from './deleted-factory.ts';
import type { DeleteFlags } from './kinds.ts';
import { namespaceOf, oneNamed } from './one.ts';
import { typedOf } from './typed.ts';

/**
 * What the api answers of a delete, said: a run forgotten has its own line, a Secret who still waits for it, the rest the resource and
 * name.
 */
const lineOf = (resource: string, name: string, answer: unknown) => {
  if (resource === 'secrets') return [`${resource}/${name} deleted`, ...awaitedLines(answer as SecretRemoved)].join('\n');
  if (resource !== 'runs' || typeof answer !== 'object' || answer === null) return `${resource}/${name} deleted`;
  if ('missing' in answer)
    return String(answer.missing).startsWith(`${name}  `) ? String(answer.missing) : `${name}  ${String(answer.missing)}`;
  return 'id' in answer ? forgottenLine(answer as Parameters<typeof forgottenLine>[0]) : `${resource}/${name} deleted`;
};

/** The lines of what waits once a Secret is removed: each key something still names, with what names it and the command that sets it. */
const awaitedLines = ({ name, namespace, awaited }: SecretRemoved) =>
  awaited.map(
    ({ key, usedBy }) =>
      `  ${key} is awaited by ${usedBy.map((user) => `${user.name} as ${user.as}`).join(', ')}: nemia factory secret set ${namespace} ${name} ${key}`,
  );

/** The refusal of a delete's choices given where they may not be (`deleteSwitchesOf`), by why. */
const SWITCHES_REFUSED = {
  'runs-only': 'nemia delete: --delete-branches and --force-unmerged are for runs: `nemia delete runs/<id> --delete-branches`',
  'factories-only': 'nemia delete: --cancel-runs is for a factory: `nemia delete factories/<name> --cancel-runs`',
  'no-products': 'nemia delete: --products is for runs and factories: `nemia delete runs/<id> --products keep`',
  'forced-alone':
    'nemia delete: --force-unmerged goes beside --delete-branches: `nemia delete runs/<id> --delete-branches --force-unmerged`',
} as const;

/**
 * `nemia delete`, on the words after `delete`: answers the exit code, or throws its refusal.
 * @param args The words typed after `delete`: the resource and the objects' names, `-n`, and a run's branch switches.
 */
export async function remove(args: readonly string[]) {
  const typed = typedOf(DELETE_WORDS, args);
  if (typed === undefined) return 0;
  const one = await oneNamed('delete', typed);
  const products = textArg(typed, 'products');
  const flags: DeleteFlags = {
    deleteBranches: switchArg(typed, 'deleteBranches'),
    forceUnmerged: switchArg(typed, 'forceUnmerged'),
    products: PRODUCT_FATES.find((fate) => fate === products) ?? null,
    cancelRuns: switchArg(typed, 'cancelRuns'),
  };
  const names = [one.name, ...one.rest];
  const { resource } = one;
  const judged = deleteSwitchesOf(deletedKindOf(resource.kind), flags);
  if (judged !== 'taken') throw new Refused(SWITCHES_REFUSED[judged]);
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
async function deletion(one: Awaited<ReturnType<typeof oneNamed>>, name: string, flags: DeleteFlags) {
  const { resource, calls } = one;
  const namespace = await spaceOf(one, name);
  const call = resource.namespaced ? calls.delete?.in?.(namespace, name, flags) : calls.delete?.all?.(name, flags);
  if (call === undefined)
    throw new Refused(`nemia delete: ${resource.name} are not deleted by delete: see \`nemia explain ${resource.name}\``);
  const answer = await asked('delete', call);
  if (resource.kind === 'Factory') return deletedFactoryLine(await deletedFactory(answer as FactoryDeletion));
  return lineOf(resource.name, name, answer);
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
