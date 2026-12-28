/**
 * Whether the web app in `dist/` is the build of the sources as they stand, so a run of the e2e need not build it again: a session
 * that fixes a page's assertions and runs its pages over and over built the same app each time, sixteen seconds a run, and each of CI's
 * shards built it once more.
 *
 * What a build reads is fingerprinted (`inputsOf`): every file of the board but its tests, its pictures and what a build writes, every
 * file of `objects` and `ui` (which the board imports by their entries, as source) but their tests, the lockfile and the root's
 * `tsconfig.base.json`, each by its path and content, so another checkout of the same commit has the same fingerprint. A build leaves it
 * in `dist/` (`stamp`), which vite empties before it builds, so a stamp is always of the build beside it. `takes` reads it back: a run
 * told its build was handed to it (`--built`, CI's shards) refuses one that is not of its sources, and never builds in its place.
 *
 * Run as a program, `node apps/web/test/e2e/built.ts` stamps the build `npm run build` just made, as CI's `build` job does before it
 * hands it on. It imports Node's built-ins alone.
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

/** The stamp's name in `dist/`. */
const STAMP = '.e2e-built';

/** The folders of the board no build reads, or that a build or a run writes. */
const NOT_READ = new Set(['dist', 'node_modules', 'test', '.e2e', 'storybook-static', '.turbo', '.tanstack']);

/** Every file under `dir`, by its path from `from`, but those under a folder of `skipped` directly in `dir`. */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- it returns its own call, whose type inference cannot give
function filesOf(dir: string, from: string, skipped: ReadonlySet<string>): string[] {
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((entry) => !skipped.has(entry.name))
    .flatMap((entry) => {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) return filesOf(file, from, new Set(['node_modules']));
      return entry.isFile() ? [path.relative(from, file)] : [];
    });
}

/**
 * The fingerprint of what a build of the board reads: the board's own files, those of `objects` and `ui`, the lockfile and the root's
 * `tsconfig.base.json`, each by path and content. Two trees with one fingerprint build one app.
 *
 * @param web the board's folder.
 * @param repo the root of the repository that holds it.
 */
export function inputsOf(web: string, repo: string) {
  const packages = ['objects', 'ui'].map((name) => path.join(repo, 'packages', name));
  const roots = ['package-lock.json', 'tsconfig.base.json'];
  const files = [
    ...filesOf(web, repo, NOT_READ),
    ...packages.flatMap((folder) => filesOf(folder, repo, new Set(['node_modules', 'test', '.turbo']))),
    ...roots.filter((file) => fs.existsSync(path.join(repo, file))),
  ].sort();
  const hash = createHash('sha256');
  for (const file of files) {
    const content = fs.readFileSync(path.join(repo, file));
    hash.update(`${file}\0${content.length}\0`).update(content);
  }
  return hash.digest('hex');
}

/**
 * Leaves the fingerprint of what a build read in the `dist/` it wrote.
 *
 * @param web the board's folder.
 * @param inputs what the build read, as `inputsOf` gives it.
 */
export function stamp(web: string, inputs: string) {
  fs.writeFileSync(path.join(web, 'dist', STAMP), `${inputs}\n`);
}

/** Why a build handed to a run is not taken: there is none, nobody says what it was built from, or it was built from other sources. */
export type BuildRefusal = 'NoBuild' | 'NoStamp' | 'OtherSources';

/** A run told its build was handed to it found one it cannot take: `reason` is the case. */
export class BuildRefused extends Error {
  readonly reason: BuildRefusal;
  /**
   * @param message What the runner says, with the fix.
   * @param reason The case refused.
   */
  constructor(message: string, reason: BuildRefusal) {
    super(message);
    this.reason = reason;
  }
}

/** Why `web`'s `dist/` is not the build of `inputs`, or `undefined` where it is. */
const faultOf = (web: string, inputs: string) => {
  const file = path.join(web, 'dist', STAMP);
  if (!fs.existsSync(path.join(web, 'dist', 'index.html'))) return 'NoBuild' satisfies BuildRefusal;
  if (!fs.existsSync(file)) return 'NoStamp' satisfies BuildRefusal;
  return fs.readFileSync(file, 'utf8').trim() === inputs ? undefined : ('OtherSources' satisfies BuildRefusal);
};

/** What each refusal of a handed build says is wrong with it. */
const FAULTS: Readonly<Record<BuildRefusal, string>> = {
  NoBuild: 'holds no build',
  NoStamp: 'holds a build with no stamp, so nobody says what it was built from',
  OtherSources: 'holds the build of other sources than this checkout has',
};

/**
 * Whether a run takes the build in `dist/` as it is, rather than build the board. Throws `BuildRefused` where the build was handed to
 * the run and is not the build of its sources.
 *
 * @param web the board's folder.
 * @param inputs what a build would read now, as `inputsOf` gives it.
 * @param handed whether the run was told its build is in `dist/` already (`--built`).
 */
export function takes(web: string, inputs: string, handed: boolean) {
  const fault = faultOf(web, inputs);
  if (fault !== undefined && handed)
    throw new BuildRefused(
      `--built says apps/web/dist holds the build of these sources, and it ${FAULTS[fault]}: in CI, re-run every job of the run, so its ` +
        'build job hands on a new one; by hand, drop --built and the run builds the app itself',
      fault,
    );
  return fault === undefined;
}

if (import.meta.main) {
  const web = path.join(import.meta.dirname, '..', '..');
  if (!fs.existsSync(path.join(web, 'dist', 'index.html'))) {
    process.stderr.write('e2e: apps/web/dist holds no build to stamp: run `npm run build` first\n');
    process.exit(1);
  }
  const inputs = inputsOf(web, path.join(web, '..', '..'));
  stamp(web, inputs);
  process.stdout.write(`e2e: apps/web/dist is stamped as the build of ${inputs}\n`);
}
