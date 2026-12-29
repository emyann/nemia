/**
 * Runs every story in the pinned place, compared against its approved picture:
 * `npm run stories [-- [--update] [<file>…]]`, from `apps/web`, which runs `node test/e2e/stories/pinned.ts`.
 *
 * The pinned place is where CI's `e2e-stories` job and a step's server both draw: Ubuntu 24.04 on x64, Chromium the build the lockfile's
 * `playwright` installs (`npx playwright install chromium`), the board's faces from npm (`@fontsource`), and the stories project's own
 * window, zone, locale, clock and motion (`vitest.config.ts`, `.storybook/compare.ts`). There the stories project compares each story
 * against its approved picture (`STORIES_PINNED=1`, `.storybook/approved.ts`). What a run does with the pictures, and why it is refused,
 * exit 2, is `storiesRunOf`'s (`storiesRun.ts`), asked before anything starts.
 *
 * `--update <file>…` redraws the approved pictures of the story files named where they stand, `test/approved`: Vitest writes over each
 * that differs and adds each that is missing (`UPDATE_SNAPSHOT=all`; every other run is given `none`), and never writes one that
 * matches. It runs only in the pinned place, never under CI. A story that fails its play, axe or a stable screenshot is not redrawn,
 * and fails the run. It clears the attachments of the last run first.
 *
 * Anywhere else a picture would be the machine's and not the change's: on a person's machine the stories run with no comparison, and this
 * says why first; under CI (`CI` set) it refuses, naming the runner to pin, since a
 * CI job that compared nothing would pass green while checking nothing. CI's `e2e-stories` job runs on `ubuntu-24.04`, the runner this
 * place names, held by `test/e2e-look.test.ts`. Before it starts them it says how many story files run at once, the storybook project's
 * bound (`storiesWorkersOf`, `.storybook/workers.ts`, which `vitest.config.ts` reads too), so a log says what its time was measured at.
 *
 * Each `<file>` is a story file, from `apps/web`, to run alone. It exits as Vitest exits.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';
import { APPROVED } from '../../../.storybook/approved.ts';
import { STORIES_WORKERS, storiesWorkersOf } from '../../../.storybook/workers.ts';
import type { StoriesRefusal } from '../../../contracts/stories-run.contract.ts';
import { storiesRunOf } from './storiesRun.ts';

/** The variable that turns the comparison on (`vitest.config.ts`). */
const PINNED = 'STORIES_PINNED';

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

/** Where a run stands. */
export type Place = {
  /** Why this machine is not the pinned place, or nothing where it is (`unpinnedBecause`). */
  readonly why: string | undefined;
  /** Whether this runs under CI (`CI` set). */
  readonly ci: boolean;
};

/**
 * The approved pictures the board at `web` holds, each by its path from `web` and when it was last written, in path order.
 * @param web The board's folder.
 */
const picturesIn = (web: string) => {
  const at = path.join(web, APPROVED);
  if (!fs.existsSync(at)) return [];
  return fs
    .readdirSync(at, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.png'))
    .sort()
    .map((file) => ({ file: path.join(APPROVED, file), written: fs.statSync(path.join(at, file)).mtimeMs }));
};

/** The folder of the parts more than one surface draws, from the board's. */
const SHARED = '../../packages/ui/src/parts';

/** Whether `file`, from the board's folder `web`, is a story file there or of a shared part. */
const isStoryIn = (web: string, file: string) => {
  const at = path.resolve(web, file);
  return (
    [web, path.resolve(web, SHARED)].some((dir) => at.startsWith(`${dir}${path.sep}`)) &&
    at.endsWith('.stories.tsx') &&
    (fs.statSync(at, { throwIfNoEntry: false })?.isFile() ?? false)
  );
};

/** What a refusal says, and what to do next: `what` the run would have drawn, and `why` this machine is not the pinned place. */
const refusalSaid = (because: StoriesRefusal, what: 'nothing' | 'in-place', why: string | undefined) => {
  if (because === 'ci-writes') return 'CI never writes an approved picture: redraw it outside CI, in the pinned place, and commit it';
  if (because === 'unnamed')
    return 'name the story files whose approved pictures to redraw: npm run stories -- --update <file>.stories.tsx';
  return what === 'nothing'
    ? `CI compares no approved picture here, since ${why}: run the job on runs-on: ubuntu-${SYSTEM.version} and install the lockfile's Chromium (npx playwright install chromium, from apps/web)`
    : `no approved picture is drawn here, since ${why}: draw it in the pinned place, Ubuntu ${SYSTEM.version} with the lockfile's Chromium`;
};

/** Why the arguments ask for no run there is, or nothing where they ask for one. */
const misasked = (web: string, flags: readonly string[], files: readonly string[]) => {
  const unknown = flags.filter((flag) => flag !== '--update');
  if (unknown.length > 0)
    return `npm run stories takes --update and story files, not ${unknown.join(' ')}: ${
      unknown.includes('-u') ? 'spell it --update <file>.stories.tsx' : 'take it off'
    }`;
  const strays = flags.includes('--update') ? files.filter((file) => !isStoryIn(web, file)) : [];
  return strays.length > 0
    ? `--update takes story files that exist, from apps/web, and ${strays.join(', ')} is none: name each whole, src/components/…/<file>.stories.tsx, or ${SHARED}/<file>.stories.tsx`
    : undefined;
};

/** Says which approved pictures a redraw of the board at `web` wrote, against those it held `before`. */
const redrawnSaid = (web: string, before: ReturnType<typeof picturesIn>) => {
  const written = picturesIn(web).filter((now) => !before.some((was) => was.file === now.file && was.written === now.written));
  console.log(
    written.length > 0
      ? `stories: ${written.length} approved picture${written.length === 1 ? '' : 's'} redrawn:\n${written.map((one) => `  ${one.file}\n`).join('')}` +
          'commit them with the change; node test/e2e/stories/changed.ts --base <ref> then names those the commits added, changed and removed'
      : 'stories: no approved picture redrawn: every one compared matches',
  );
};

/**
 * Runs the stories of the board at `web` as `argv` asks, where `place` says it stands. Answers the exit code: Vitest's, or 2 where the
 * run is refused, before anything starts.
 * @param web The board's folder: where Vitest runs, and what holds the pictures.
 * @param argv The command's arguments: `--update`, and story files.
 * @param place Whether this is the pinned place, and whether it is CI.
 */
export const runStories = (web: string, argv: readonly string[], place: Place) => {
  const refused = (said: string) => {
    console.error(`stories: ${said}`);
    return 2;
  };
  const flags = argv.filter((arg) => arg.startsWith('-'));
  const files = argv.filter((arg) => !arg.startsWith('-'));
  const wrong = misasked(web, flags, files);
  if (wrong !== undefined) return refused(wrong);
  const draws = flags.includes('--update') ? 'in-place' : 'nothing';
  const run = storiesRunOf({
    draws,
    pinned: place.why === undefined,
    ci: place.ci,
    named: files.length > 0,
  });
  if (run.kind === 'refused') return refused(refusalSaid(run.because, draws, place.why));
  const cores = os.availableParallelism();
  const bound = storiesWorkersOf({ ci: place.ci, asked: process.env[STORIES_WORKERS], cores });
  if (bound.kind === 'refused') return refused(bound.message);
  if (run.kind === 'uncompared')
    console.warn(`stories: compared against no approved picture, since ${place.why}; CI's e2e-stories job compares them`);
  if (run.kind === 'redraw') {
    fs.rmSync(path.join(web, '.vitest', 'attachments', 'approved'), { recursive: true, force: true });
    console.log('stories: in the pinned place, redrawing the approved pictures that differ (test/approved)');
  }
  const asked = Number(process.env[STORIES_WORKERS] || bound.workers);
  if (asked > bound.workers)
    console.warn(
      `stories: ${STORIES_WORKERS}=${asked} is held to ${bound.workers}, since this machine's memory is shared: more would fill it`,
    );
  console.log(`stories: ${bound.workers} story file${bound.workers === 1 ? '' : 's'} at a time, on a machine of ${cores} cores`);
  const before = picturesIn(web);
  const named = run.kind === 'redraw' ? files.map((file) => path.resolve(web, file)) : files;
  const ran = spawnSync('npx', ['vitest', 'run', '--project=storybook', ...named], {
    cwd: web,
    stdio: 'inherit',
    env: {
      ...process.env,
      [PINNED]: run.kind === 'uncompared' ? '0' : '1',
      UPDATE_SNAPSHOT: run.kind === 'redraw' ? 'all' : 'none',
    },
  });
  if (run.kind === 'redraw') redrawnSaid(web, before);
  return ran.status ?? 1;
};

if (import.meta.main)
  process.exitCode = runStories(WEB, process.argv.slice(2), {
    why: unpinnedBecause(
      fs.existsSync('/etc/os-release') ? fs.readFileSync('/etc/os-release', 'utf8') : undefined,
      { os: process.platform, arch: process.arch },
      fs.existsSync(chromium.executablePath()),
    ),
    ci: Boolean(process.env.CI),
  });
