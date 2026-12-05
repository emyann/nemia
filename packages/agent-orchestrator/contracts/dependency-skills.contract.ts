/**
 * A path a volume declares its dependencies' skills under (agent-orchestrator, src/factory/volume/volume.ts, `pathStays`, which
 * `dependencyPathsRefusal` asks of each declared path, and the refusal of a path given twice): a path from
 * the volume's folder whose last name is a skill's folder, `*` standing for any run of characters within one name
 * (`node_modules/*\/skills/*`, `node_modules/@*\/*\/skills/*`). Nemia reads no manifest and knows no ecosystem: the person says where, on
 * the volume in the factory's own file. A path is refused when it could leave the volume or walk it whole: absolute, with an empty, `.`
 * or `..` name, with `**`, or with a `\`. Pure: the walk under the paths is the store's.
 *
 * Each spec exports its type under the function's name, and the code takes it. Every type the signatures need is declared here.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * Whether a declared path is one a walk may read: relative, written with `/`, and no name of it empty, `.`, `..` or holding `**`, which
 * would leave the folder it is read in or walk it whole. Written by the places a bad name can stand (the whole path, its start, its end,
 * between two `/`), since the verifier reads no `split`.
 */
const stays = (p: string) =>
  !p.startsWith('/') &&
  !p.includes('\\') &&
  !p.includes('**') &&
  p !== '' &&
  p !== '.' &&
  p !== '..' &&
  !p.startsWith('./') &&
  !p.startsWith('../') &&
  !p.endsWith('/') &&
  !p.endsWith('/.') &&
  !p.endsWith('/..') &&
  !p.includes('//') &&
  !p.includes('/./') &&
  !p.includes('/../');

const pathStaysSpec = spec<(p: string) => boolean>({
  ensures: {
    staysExactly: {
      description:
        'A path is one a walk may read exactly when it is relative, written with /, and none of its names is empty, ., .. or holds **',
      condition: ({ input: [p], output }) => output === stays(p),
    },
  },
});

/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type PathStays = Implementation<typeof pathStaysSpec>;

/** Whether the paths at `i` and `j`, where both are there, are two paths. */
const apart = (paths: readonly string[], i: number, j: number) => {
  const a = paths.at(i);
  const b = paths.at(j);
  return a === undefined || b === undefined || a !== b;
};

/** Whether no path is given twice, each pair written out for the solver. */
const given = (paths: readonly string[]) =>
  apart(paths, 0, 1) && apart(paths, 0, 2) && apart(paths, 0, 3) && apart(paths, 1, 2) && apart(paths, 1, 3) && apart(paths, 2, 3);

const dependencyPathsRefusalSpec = spec<(paths: readonly string[]) => string | undefined>({
  /** Bounded for the solver: a volume declares a handful of paths. */
  requires: ({ input: [paths] }) => paths.length <= 4,
  ensures: {
    refusesALeavingPath: {
      description: 'The paths are refused where one could leave the volume or walk it whole',
      condition: ({ input: [paths], output }) => output !== undefined || paths.every(stays),
    },
    refusesAPathTwice: {
      description: 'The paths are refused where one is given twice',
      condition: ({ input: [paths], output }) => output !== undefined || given(paths),
    },
    refusesNothingElse: {
      description: 'Every other list is taken: the paths are refused only for one of those two reasons',
      condition: ({ input: [paths], output }) => output === undefined || !paths.every(stays) || !given(paths),
    },
  },
});

/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type DependencyPathsRefusal = Implementation<typeof dependencyPathsRefusalSpec>;
