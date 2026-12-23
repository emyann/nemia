/**
 * Runs every story in the pinned place, compared against its approved picture: `npm run stories [-- [--candidates] [<file>…]]`, from
 * `apps/web`, which runs `node test/e2e/stories/pinned.ts`.
 *
 * The pinned place is where CI's `e2e-stories` job and a step's server both draw: Ubuntu 24.04 on x64, Chromium the build the lockfile's
 * `playwright` installs (`npx playwright install chromium`), the board's faces from npm (`@fontsource`), and the stories project's own
 * window, zone, locale, clock and motion (`vitest.config.ts`, `.storybook/compare.ts`). There the stories project compares each story
 * against its approved picture (`STORIES_PINNED=1`, `.storybook/approved.ts`), or its candidate where the branch holds one. No run writes
 * an approved picture (`UPDATE_SNAPSHOT=none`). `--candidates` draws the pictures that differ as candidates, `test/candidates`, beside the
 * approved ones, to commit with the change: it runs only in the pinned place, exit 2 elsewhere, and clears the attachments of the last run
 * first. A review approves candidates, `test/e2e/stories/approve.ts` moves them.
 *
 * Anywhere else a picture would be the machine's and not the change's: on a person's machine or a step's the stories
 * run with no comparison, and this says why first; under CI (`CI` set) it refuses, exit 2, naming the runner to pin, since a CI job
 * that compared nothing would pass green while checking nothing (`placeVerdict`). CI's `e2e-stories` job runs on `ubuntu-24.04`, the
 * runner this place names, held by `test/e2e-look.test.ts`. Before it starts them it says how many story files run at once, the storybook
 * project's bound (`storiesWorkersOf`, `.storybook/workers.ts`, which `vitest.config.ts` reads too), so a log says what its time was
 * measured at.
 *
 * Each `<file>` is a story file, from `apps/web`, to run alone. It exits as Vitest exits.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';
import { CANDIDATES } from '../../../.storybook/approved.ts';
import { STORIES_WORKERS, storiesWorkersOf } from '../../../.storybook/workers.ts';

/** The variable that turns the comparison on (`vitest.config.ts`). */
const PINNED = 'STORIES_PINNED';

/** The variable that has a run draw candidates (`vitest.config.ts`). */
const CANDIDATES_RUN = 'STORIES_CANDIDATES';

/** The system the pictures are drawn on, as `/etc/os-release` names it. */
export const SYSTEM = { id: 'ubuntu', version: '24.04' } as const;

/** The board's folder. */
const WEB = path.resolve(import.meta.dirname, '..', '..', '..');

/**
 * Why this machine is not the pinned place, or nothing where it is.
 * @param osRelease The text of `/etc/os-release`, or nothing where there is none.
 * @param platform The machine's platform and architecture, as Node names them.
 * @param browser Whether the lockfile's Chromium is installed.
 */
const unpinnedBecause = (osRelease: string | undefined, platform: { os: string; arch: string }, browser: boolean) => {
  const field = (name: string) => new RegExp(`^${name}="?([^"\\n]*)"?$`, 'm').exec(osRelease ?? '')?.[1];
  if (platform.os !== 'linux' || platform.arch !== 'x64') return `this is ${platform.os} on ${platform.arch}, not Linux on x64`;
  if (field('ID') !== SYSTEM.id || field('VERSION_ID') !== SYSTEM.version)
    return `this is ${field('PRETTY_NAME') ?? 'a system with no /etc/os-release'}, not Ubuntu ${SYSTEM.version}`;
  if (!browser) return "the lockfile's Chromium is not installed: npx playwright install chromium, from apps/web";
  return undefined;
};

/** The candidate pictures the board's folder holds, each by its path from it, in path order. */
const candidatesHeld = () => {
  const folder = path.join(WEB, CANDIDATES);
  if (!fs.existsSync(folder)) return [];
  return fs
    .readdirSync(folder, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.png'))
    .map((file) => path.join(CANDIDATES, file))
    .sort();
};

/**
 * Whether a run is refused for asking to draw candidates off the pinned place, where a picture would be the machine's.
 * @param candidates Whether the run asks for `--candidates`.
 * @param why Why this machine is not the pinned place, or nothing where it is (`unpinnedBecause`).
 */
export const refusesCandidates = (candidates: boolean, why: string | undefined) => candidates && why !== undefined;

/** What a run of the stories does where it stands: compares, runs with no comparison, or refuses. */
type PlaceVerdict = 'compare' | 'uncompared' | 'refused';

/**
 * What a run of the stories does: it compares in the pinned place; elsewhere it runs with no comparison, but under CI, where it
 * refuses, since a job that compared nothing would pass while checking nothing.
 * @param why Why this machine is not the pinned place, or nothing where it is (`unpinnedBecause`).
 * @param ci Whether this runs under CI (`CI` set).
 */
export const placeVerdict = (why: string | undefined, ci: boolean) => {
  if (why === undefined) return 'compare' satisfies PlaceVerdict;
  return (ci ? 'refused' : 'uncompared') satisfies PlaceVerdict;
};

if (import.meta.main) run();

/** Runs the stories as `process.argv` asks, where this machine stands. */
function run() {
  const argv = process.argv.slice(2);
  const candidates = argv.includes('--candidates');
  const files = argv.filter((arg) => arg !== '--candidates');
  const unknown = files.filter((arg) => arg.startsWith('-'));
  if (unknown.length) {
    console.error(
      `npm run stories takes --candidates and story files, not ${unknown.join(' ')}: ${
        unknown.some((arg) => arg === '--update' || arg === '-u')
          ? 'no run writes an approved picture; draw candidates with npm run stories -- --candidates <file>.stories.tsx'
          : 'npm run stories -- --candidates <file>.stories.tsx'
      }`,
    );
    process.exit(2);
  }
  const why = unpinnedBecause(
    fs.existsSync('/etc/os-release') ? fs.readFileSync('/etc/os-release', 'utf8') : undefined,
    { os: process.platform, arch: process.arch },
    fs.existsSync(chromium.executablePath()),
  );
  const verdict = placeVerdict(why, Boolean(process.env.CI));
  if (verdict === 'refused') {
    console.error(
      `stories: CI compares no approved picture here, since ${why}: run the job on runs-on: ubuntu-${SYSTEM.version} and install the lockfile's Chromium (npx playwright install chromium, from apps/web)`,
    );
    process.exit(2);
  }
  if (refusesCandidates(candidates, why)) {
    console.error(
      `stories: no candidate is drawn here, since ${why}: draw them on the pinned place, Ubuntu ${SYSTEM.version} with the lockfile's Chromium`,
    );
    process.exit(2);
  }
  if (why) console.warn(`stories: compared against no approved picture, since ${why}; CI's e2e-stories job compares them`);
  else if (candidates) {
    fs.rmSync(path.join(WEB, '.vitest', 'attachments', 'approved'), { recursive: true, force: true });
    console.log(
      'stories: in the pinned place, drawing the pictures that differ as candidates (test/candidates): commit them with the change',
    );
  }
  const cores = os.availableParallelism();
  const bound = storiesWorkersOf({ ci: Boolean(process.env.CI), asked: process.env[STORIES_WORKERS], cores });
  if (bound.kind === 'refused') {
    console.error(`stories: ${bound.message}`);
    process.exit(2);
  }
  const asked = Number(process.env[STORIES_WORKERS] || bound.workers);
  if (asked > bound.workers)
    console.warn(
      `stories: ${STORIES_WORKERS}=${asked} is held to ${bound.workers}, since this machine's memory is shared: more would fill it`,
    );
  console.log(`stories: ${bound.workers} story file${bound.workers === 1 ? '' : 's'} at a time, on a machine of ${cores} cores`);
  const ran = spawnSync('npx', ['vitest', 'run', '--project=storybook', ...files], {
    cwd: WEB,
    stdio: 'inherit',
    env: { ...process.env, [PINNED]: why ? '0' : '1', UPDATE_SNAPSHOT: 'none', ...(candidates ? { [CANDIDATES_RUN]: '1' } : {}) },
  });
  if (candidates) {
    const held = candidatesHeld();
    console.log(
      held.length
        ? `stories: ${held.length} candidate${held.length === 1 ? '' : 's'} held in test/candidates: hand them with node test/e2e/stories/changed.ts --base <ref> --out <dir>`
        : 'stories: no candidate held: every picture matches',
    );
  }
  process.exit(ran.status ?? 1);
}
