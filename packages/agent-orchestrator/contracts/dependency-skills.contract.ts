/**
 * The paths a volume declares its dependencies' skills under (agent-orchestrator, src/factory/volume/volume.ts,
 * `dependencyPathsRefusal`): each a path from the volume's folder whose last name is a skill's folder, `*` standing for any run of
 * characters within one name (`node_modules/*\/skills/*`, `node_modules/@*\/*\/skills/*`). Nemia reads no manifest and knows no
 * ecosystem: the person says where, on the volume in the factory's own file. A path is refused when it could leave the volume or walk it
 * whole: absolute, with an empty, `.` or `..` name, with `**`, or with a `\`; and the paths are refused when one is given twice. Pure:
 * the walk under the paths is the store's.
 *
 * Each spec exports its type under the function's name, and the code takes it. Every type the signatures need is declared here.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** Whether one name of a declared path stays inside the folder it is read in and walks one level: not empty, `.`, `..` or `**`. */
const nameStays = (name: string) => name !== '' && name !== '.' && name !== '..' && !name.includes('**');

/** Whether a declared path is one a walk may read: relative, written with `/`, and every name of it staying (`nameStays`). */
const pathStays = (p: string) => !p.startsWith('/') && !p.includes('\\') && p.split('/').every(nameStays);

/** Whether `paths` gives one path twice. */
const twice = (paths: readonly string[]) => paths.some((p, i) => paths.slice(i + 1).includes(p));

const dependencyPathsRefusalSpec = spec<(paths: readonly string[]) => string | undefined>({
  /** Bounded for the solver: a volume declares a handful of paths. */
  requires: ({ input: [paths] }) => paths.length <= 4,
  ensures: {
    refusedExactly: {
      description:
        'The paths are refused exactly when one could leave the volume or walk it whole, or one is given twice: every other list is taken',
      condition: ({ input: [paths], output }) => (output !== undefined) === (!paths.every(pathStays) || twice(paths)),
    },
  },
});

/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type DependencyPathsRefusal = Implementation<typeof dependencyPathsRefusalSpec>;
