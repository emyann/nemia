/**
 * What the store's root holds, listed for a sweep to size (`storeRoots`), and the room left on the file system that holds it
 * (`storeFree`), read with Node and no process. A store: it lists folders and reads no record.
 */
import fs from 'node:fs';
import path from 'node:path';
import { FACTORIES_FOLDER } from '../factory/harness-folder/harness-folder.ts';
import { uploadsDir } from '../store-files/paths.store.ts';
import { kindAt, partOf, PER_RUN, UPLOADS_SPOT, type DiskPart, type DiskRoot } from './disk.ts';

/** The bytes a block of `lstat` counts, whatever the file system's own block is. */
const BLOCK = 512;

/**
 * A folder counted for itself alone, as a root of `part` of its kind (`kindAt`): its own blocks, the names under it left to roots of
 * their own.
 */
const alone = (part: DiskPart, at: string) =>
  ({ part, kind: kindAt(part), path: at, own: fs.lstatSync(at).blocks * BLOCK }) satisfies DiskRoot;

/**
 * The roots of a part kept by run, whose folder is `at`: the folder alone, and each name under it a root of its own, by its name and
 * of its kind (`kindAt`). The folder whole as one root where it does not list, so a walk says what did not read of it.
 */
function runRoots(part: DiskPart, at: string) {
  try {
    const names = fs.readdirSync(at);
    return [
      alone(part, at),
      ...names.map((name) => ({ part, kind: kindAt(part, name), name, path: path.join(at, name) }) satisfies DiskRoot),
    ] satisfies DiskRoot[];
  } catch {
    return [{ part, kind: kindAt(part), path: at }] satisfies DiskRoot[];
  }
}

/**
 * The roots of the factories' folder `at`, `other`: the folder alone, each name under it whole but a factory's own folder, which is
 * counted alone with each name under it but its `harness` folder, whose records the runtime counts as `sessions` (`withKept`).
 */
function factoriesRoots(at: string) {
  try {
    return [
      alone('other', at),
      ...fs.readdirSync(at).flatMap((name) => {
        const inner = path.join(at, name);
        if (!fs.statSync(inner).isDirectory()) return [{ part: 'other', kind: kindAt('other'), path: inner } satisfies DiskRoot];
        return [
          alone('other', inner),
          ...fs
            .readdirSync(inner)
            .filter((entry) => entry !== 'harness')
            .map((entry) => ({ part: 'other', kind: kindAt('other'), path: path.join(inner, entry) }) satisfies DiskRoot),
        ];
      }),
    ] satisfies DiskRoot[];
  } catch {
    return [{ part: 'other', kind: kindAt('other'), path: at }] satisfies DiskRoot[];
  }
}

/**
 * Everything the store's root holds, as the roots of one walk, which together count each name of the store once: the root alone, as
 * `other`; each name under it whole, by its part (`partOf`); and for a part kept by run (`PER_RUN`), its folder alone and each name
 * under it.
 *
 * @returns The roots, the store's own first.
 * @throws When the store's root does not list: there is nothing to size, and a reading of nothing would say the store is empty.
 * @param home The store's directory (`WF_ROOT`).
 */
export function storeRoots(home: string) {
  const names = fs.readdirSync(home);
  return [
    alone('other', home),
    ...names.flatMap((name) => {
      const part = partOf(name);
      const at = path.join(home, name);
      if (name === FACTORIES_FOLDER) return factoriesRoots(at);
      if (at === uploadsDir(home)) return [{ part, kind: kindAt(part), spot: UPLOADS_SPOT, path: at } satisfies DiskRoot];
      return (PER_RUN.includes(part) ? runRoots(part, at) : [{ part, kind: kindAt(part), path: at }]) satisfies DiskRoot[];
    }),
  ] satisfies DiskRoot[] as DiskRoot[];
}

/**
 * The room on the file system that holds the store: the bytes free to this process, and the file system's size. Inside a virtual
 * machine it is the machine's own disk, whatever the host has left.
 * @param home The store's directory (`WF_ROOT`).
 */
export function storeFree(home: string) {
  const stat = fs.statfsSync(home);
  return { free: stat.bavail * stat.bsize, size: stat.blocks * stat.bsize };
}
