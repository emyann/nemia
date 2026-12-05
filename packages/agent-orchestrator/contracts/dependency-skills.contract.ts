/**
 * A path a volume declares its dependencies' skills under (agent-orchestrator, src/factory/volume/volume.ts, `pathStays`, which
 * `dependencyPathsRefusal` asks of each declared path before it refuses one given twice, a plain comparison its tests hold): a path from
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
