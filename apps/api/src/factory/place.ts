/**
 * Where a request is answered: the factory it names (`?factory=`) and the repository it names (`?repo=`), resolved once for every route by
 * `served` (layer.ts), so no handler reads either off the request itself, and the api reads no path a request invents.
 *
 * A request is placed by its factory alone. One that names none, or names `default`, is answered in the default factory, which reads no
 * repository — yours and the builtins alone — unless its `?repo=` is one a filed factory works on. The api's own repository is never a
 * request's: it is the folder the daemon's pass ticks in (`repoOf`, main.ts) and nothing else. A factory is read from the store's root
 * (`factoryOrNone`), never written: the `nemia factory <verb>` verbs are the one writer of its record.
 */
import { DEFAULT_NAMESPACE } from 'objects';
import path from 'node:path';
import { Effect } from 'effect';
import { factoryOrNone, Invalid, listedAt, outsideRefusal, StoreRoot, volumeAddLine, workedOn, type Factory } from 'agent-orchestrator';

/**
 * What a request is answered in: its repository, none where it has none; its factory, none for the default factory; and whether the
 * request named either (`?factory=`, `?repo=`), which a page read per factory tells from a request that leaves both to the api.
 */
export type Place = {
  repo: string | undefined;
  factory: Factory | undefined;
  named: boolean;
  /** Whether the request named `?repo=`: a card's start refuses one, its factory placing the run (`cardStart`). */
  repoNamed: boolean;
};

/** What of the request `placeFor` reads: its query's `factory` and `repo`, each undefined where it is not given. */
export type PlaceQuery = { factory: string | undefined; repo: string | undefined };

/** How a request's program is run (`Served.inRequest`): over the request's services, its look at the store's files among them. */
export type RunIn = <A, E>(program: Effect.Effect<A, E>) => Promise<A>;

/**
 * Every repository a request in the default factory may name, each as `path.resolve` spells it, named once: those of each factory in the
 * store at `home` whose file reads, in the order the Factory door lists them (`listedAt`).
 */
async function knownRepos(home: string, run: RunIn) {
  return [...new Set((await run(listedAt(home))).flatMap((listing) => ('error' in listing ? [] : workedOn(listing))))];
}

/**
 * The repository of `known` that holds the folder `named`: itself where it is one, else the deepest one it is under, as a command typed
 * in a subfolder of a repository is about that repository; none where no known repository holds it.
 */
const holdingOf = (named: string, known: readonly string[]) =>
  known
    .filter((repo) => named === repo || named.startsWith(repo.endsWith(path.sep) ? repo : `${repo}${path.sep}`))
    .sort((a, b) => b.length - a.length)[0];

/** Why the default factory does not serve `repo`, which none of `known` is: an `Invalid`, naming them and the file that adds one. */
const unknownRepo = (repo: string, known: readonly string[]) =>
  new Invalid({
    details: { causes: [{ reason: 'FieldValueInvalid', field: 'query.repo' }] },
    message: `${repo}: the default factory reads only a repository a factory in the store works on — ${known.length ? known.join(', ') : 'there is none'} — and this is none of them. Name one of them with ?repo=, or file a factory for it: nemia factory add <name> --volume ${repo}:rw.`,
  });

/**
 * Why the factory `factory` does not serve `repo`, not one of its repositories: an `Invalid`, naming them, the `?repo=` that asks for
 * one, and the `nemia factory add` that files a factory on `repo`.
 */
const outsideRepo = (factory: Factory, repo: string) => {
  const repos = [...workedOn(factory)].sort();
  const named = repos.length
    ? `works on ${repos.join(', ')}, and this repository is not one of them. Name one of them — ?factory=${factory.name}&repo=${repos[0]} — or`
    : 'works on no repository yet:';
  return new Invalid({
    details: { kind: 'Factory', name: factory.name, causes: [{ reason: 'FieldValueInvalid', field: 'query.repo' }] },
    message: `${repo}: the factory ${factory.name} ${named} give it this one to work on: nemia apply -f volume.yaml -n ${factory.name} (spec.path the repository, spec.readOnly false).`,
  });
};

/**
 * The factory and the repository a request is answered in, read off its query, the store's factories read at `home`.
 *
 * - No factory, or `default`: the default factory, on `?repo=` resolved from where the api runs, else none. A `?repo=` is a repository a
 *   factory in the store works on (`knownRepos`), or a folder under one, read as the repository that holds it (`holdingOf`); any other is
 *   refused, `Invalid`.
 * - A factory named: read from the store at `home`, as a start reads it (`factoryOrNone`: `Invalid` for a name that is no slug or a file
 * that
 *   does not read, `NotFound` for none of that name). Its repository is `?repo=`, else its only one, else none; a `?repo=` that
 * is not among
 *   its repositories (`outsideRefusal`) is refused, `Invalid`.
 *
 * A place with no repository is not refused here: a handler that needs one asks for it (`repoNeeded`), which says why
 * there is none. Throws each refusal as the package's kind, so `app.onError` answers it by that kind.
 * @param query The request's query, read for its factory and repository.
 * @param home The store's root folder, whose factories are read.
 * @param run Runs a program of the request's, so the factories are read in its look.
 */
export async function placeFor(query: PlaceQuery, home: string, run: RunIn) {
  return { ...(await placeOf(query, home, run)), repoNamed: query.repo !== undefined };
}

/** `placeFor`'s place, but whether it named `?repo=`. */
async function placeOf(query: PlaceQuery, home: string, run: RunIn) {
  const named = query.repo === undefined ? undefined : path.resolve(query.repo);
  const factory =
    query.factory === undefined || query.factory === DEFAULT_NAMESPACE
      ? undefined
      : await run(Effect.provideService(factoryOrNone(query.factory), StoreRoot, home));
  if (factory === undefined) {
    if (named === undefined) return { repo: undefined, factory: undefined, named: query.factory !== undefined };
    const known = await knownRepos(home, run);
    const holding = holdingOf(named, known);
    if (holding === undefined) throw unknownRepo(named, known);
    return { repo: holding, factory: undefined, named: true };
  }
  if (named !== undefined) {
    if (outsideRefusal(factory, named) !== undefined) throw outsideRepo(factory, named);
    return { repo: named, factory, named: true };
  }
  const [only, ...more] = workedOn(factory);
  return { repo: only !== undefined && !more.length ? only : undefined, factory, named: true };
}

/**
 * The repository `place` is answered on, for a handler that reads or writes one: refused, `Invalid`, where it has none — a factory of
 * several repositories that the request names none of, naming them and the `?repo=` that picks one; or the default factory, which reads
 * no repository, naming the `?factory=` that picks a factory and the `nemia factory add` that files one.
 * @param place The repository and factory the request is answered in.
 */
export function repoNeeded(place: Pick<Place, 'repo' | 'factory'>) {
  if (place.repo !== undefined) return place.repo;
  if (place.factory !== undefined) {
    const repos = [...workedOn(place.factory)].sort();
    if (!repos.length)
      throw new Invalid({
        details: { kind: 'Factory', name: place.factory.name, causes: [{ reason: 'FieldValueRequired', field: 'query.repo' }] },
        message: `the factory ${place.factory.name} works on no repository yet: give it one, ${volumeAddLine(place.factory.name)}.`,
      });
    throw new Invalid({
      details: { kind: 'Factory', name: place.factory.name, causes: [{ reason: 'FieldValueRequired', field: 'query.repo' }] },
      message: `the factory ${place.factory.name} works on ${repos.join(', ')}: name the one to read, ?factory=${place.factory.name}&repo=${repos[0] ?? '<path>'}.`,
    });
  }
  throw new Invalid({
    details: { causes: [{ reason: 'FieldValueRequired', field: 'query.factory' }] },
    message:
      'the default factory reads no repository: name a factory to read in, ?factory=<name>, or file one on this repository: nemia factory add <name> --volume <path>:rw.',
  });
}

/**
 * The repository whose layer a read or a write of definitions takes beside yours: the place's own; none in the default factory with no
 * `?repo=`, nor in a factory of no repository (a template's render), each of which reads yours and the builtins alone; and, for a factory
 * named whose repository the request leaves open among several, refused as `repoNeeded` refuses it, naming the `?repo=` that picks one,
 * rather than read without a word.
 * @param place The repository and factory the request is answered in.
 */
export function repoLayer(place: Pick<Place, 'repo' | 'factory'>) {
  if (place.repo !== undefined || place.factory === undefined || !workedOn(place.factory).length) return place.repo;
  return repoNeeded(place);
}
