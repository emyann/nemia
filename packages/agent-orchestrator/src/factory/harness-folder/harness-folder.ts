/**
 * Where a harness keeps what it writes for a named factory: `harnessFolderOf` the folder in the store, `harnessFolderFor` the one a
 * session, a server-state read or a sign-in of that factory runs under. Pure: it reads no factory record and no disk, only the
 * store's layout, so the files that need a folder need not reach the factories' store.
 */
import path from 'node:path';
import { DEFAULT_NAMESPACE } from 'objects';
import { declarationOf } from '../../harness/harness.ts';

/** The folder of the store the factories' own folders are in, beside `runs/` and `inbox/`. */
export const FACTORIES_FOLDER = 'factories';

/**
 * Where a harness keeps what it writes for a named factory's sessions, server-state reads and sign-ins:
 * `<home>/factories/<factory>/harness/<harness>`,
 * a folder of the factory's own so that what the harness remembers by a server's name alone (its sign-in cache) is the factory's. The
 * harness makes it on its first use, and it goes with the factory's folder. The default factory has none and runs on the harness's own.
 * @param home The store's root.
 * @param factory The factory's name.
 * @param harness The harness's name.
 */
export const harnessFolderOf = (home: string, factory: string, harness: string) =>
  path.join(home, FACTORIES_FOLDER, factory, 'harness', harness);

/**
 * The harness folder the sessions of `factory` on `harness` run under (`harnessFolderOf`), or undefined where there is none: the
 * default factory, which runs on the harness's own, and a harness that declares no folder (`harnessFolder`).
 * @param home The store's root.
 * @param factory The run's or the servers' factory, or undefined for the default one.
 * @param harness The harness's name.
 */
export const harnessFolderFor = (home: string, factory: string | undefined, harness: string) =>
  factory === undefined || factory === DEFAULT_NAMESPACE || declarationOf(harness)?.can.includes('harnessFolder') !== true
    ? undefined
    : harnessFolderOf(home, factory, harness);
