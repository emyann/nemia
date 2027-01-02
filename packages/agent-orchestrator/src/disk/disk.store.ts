/**
 * What the store's root holds, listed for a sweep to size (`storeRoots`), and the room left on the file system that holds it
 * (`storeFree`), read with Node and no process. A store: it lists folders and reads no record.
 */
import fs from 'node:fs';
import path from 'node:path';
import { FACTORIES_FOLDER } from '../factory/harness-folder/harness-folder.ts';
import { HARNESSES } from '../harness/harness.ts';
import { currentRelease, installedReleases, pointedFolder, releasesDir } from '../release/release.store.ts';
import { newestFirst, releaseStands } from '../retention/index.ts';
import { storeNameKnown } from '../store-files/index.ts';
import { uploadsDir } from '../store-files/paths.store.ts';
import type { DiskKind, DiskPart } from 'objects';
import { kindAt, otherKind, partOf, PER_RUN, UPLOADS_SPOT, type DiskRoot } from './disk.ts';

/** The bytes a block of `lstat` counts, whatever the file system's own block is. */
const BLOCK = 512;

/**
 * A folder counted for itself alone, as a root of `part` of the kind `kind` (`kindAt` where none is given): its own blocks, the names
 * under it left to roots of their own.
 */
const alone = (part: DiskPart, at: string, kind: DiskKind = kindAt(part)) =>
  ({ part, kind, path: at, own: fs.lstatSync(at).blocks * BLOCK }) satisfies DiskRoot;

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
 * The roots of the factories' folder `at`, `other` of kind `factories`: the folder alone, each name under it whole but a factory's own
 * folder, which is counted alone with each name under it, its `harness` folder a root of `sessions` that says its factory.
 */
function factoriesRoots(at: string) {
  const kind = otherKind(FACTORIES_FOLDER, true);
  try {
    return [
      alone('other', at, kind),
      ...fs.readdirSync(at).flatMap((name) => {
        const inner = path.join(at, name);
        if (!fs.statSync(inner).isDirectory()) return [{ part: 'other', kind, path: inner } satisfies DiskRoot];
        return [
          alone('other', inner, kind),
          ...fs
            .readdirSync(inner)
            .map((entry) =>
              entry === 'harness'
                ? ({ part: 'sessions', kind: 'harness', factory: name, path: path.join(inner, entry) } satisfies DiskRoot)
                : ({ part: 'other', kind, path: path.join(inner, entry) } satisfies DiskRoot),
            ),
        ];
      }),
    ] satisfies DiskRoot[];
  } catch {
    return [{ part: 'other', kind, path: at }] satisfies DiskRoot[];
  }
}

/**
 * The root of a name under `releases/` that is no installed release: the release in use where it is the folder `pointed` the store's
 * pointer names, its own file not read; any other folder that is not hidden is a name Nemia does not know.
 */
const besideReleases = (at: string, name: string, pointed: string | null) => {
  const inner = path.join(at, name);
  if (name === pointed) return { part: 'other', kind: 'release', item: { name, stands: 'Current' }, path: inner } satisfies DiskRoot;
  const isStranger = !name.startsWith('.') && fs.lstatSync(inner, { throwIfNoEntry: false })?.isDirectory() === true;
  return (
    isStranger
      ? { part: 'other', kind: 'unknown', item: { name: `releases/${name}` }, path: inner }
      : { part: 'other', kind: 'other', path: inner }
  ) satisfies DiskRoot;
};

/**
 * The roots of the releases' folder of the store `home`: the folder alone; each installed release whole, newest first, by its tag and where
 * it stands for the sweep that removes releases (`releaseStands`), the one in use of a kind of its own; and every other name.
 */
function releasesRoots(home: string) {
  const at = releasesDir(home);
  try {
    const names = fs.readdirSync(at);
    const installed = newestFirst(installedReleases(home));
    const inUse = currentRelease(home);
    const current = inUse === null ? null : path.basename(inUse.dir);
    const folder = pointedFolder(home);
    const pointed = folder === null || path.dirname(folder) !== fs.realpathSync(at) ? null : path.basename(folder);
    const tags = new Set(installed.map((release) => release.tag));
    return [
      alone('other', at),
      ...installed.map(({ tag }) => {
        const stands = releaseStands(installed, current, tag);
        const kind = stands === 'Current' ? 'release' : 'old-release';
        return { part: 'other', kind, item: { name: tag, stands }, path: path.join(at, tag) } satisfies DiskRoot;
      }),
      ...names.filter((name) => !tags.has(name)).map((name) => besideReleases(at, name, pointed)),
    ] satisfies DiskRoot[];
  } catch {
    return [{ part: 'other', kind: kindAt('other'), path: at }] satisfies DiskRoot[];
  }
}

/** The root of a name of the store's root in `other`, which the reading names where Nemia does not know it. */
const otherRoot = (home: string, name: string) => {
  const at = path.join(home, name);
  const kind = otherKind(name, storeNameKnown(name, HARNESSES));
  return {
    part: 'other',
    kind,
    path: at,
    ...(at === uploadsDir(home) ? { spot: UPLOADS_SPOT } : {}),
    ...(kind === 'unknown' ? { item: { name } } : {}),
  } satisfies DiskRoot;
};

/**
 * Everything the store's root holds, as the roots of one walk, which together count each name of the store once: the root alone, as
 * `other`; each name under it whole, by its part (`partOf`) and, in `other`, its kind (`otherKind`); for a part kept by run (`PER_RUN`),
 * its folder alone and each name under it; and the factories' folder and the releases' by what is in them.
 *
 * @returns The roots, the store's own first.
 * @throws When the store's root does not list: there is nothing to size, and a reading of nothing would say the store is empty.
 * @param home The store's directory (`WF_ROOT`).
 */
export function storeRoots(home: string) {
  const names = fs.readdirSync(home);
  return [
    alone('other', home),
    ...names.flatMap<DiskRoot>((name) => {
      const part = partOf(name);
      const at = path.join(home, name);
      if (name === FACTORIES_FOLDER) return factoriesRoots(at);
      if (at === releasesDir(home)) return releasesRoots(home);
      if (part === 'other') return [otherRoot(home, name)];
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
