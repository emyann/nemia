/**
 * What a change did to the board's look, as JSON: the stories it reaches, the parts it leaves with none, and the approved pictures its
 * own commits added, changed or removed. `node test/e2e/stories/changed.ts --base <ref> [--targets <dir> [--out <dir>]]
 * [--changed <path>…]`, from `apps/web`.
 *
 * Every story has an approved picture, in the dark theme (`.storybook/approved.ts`); the stories
 * project compares each run against them (`npm run stories`, in the pinned place, `pinned.ts`), and an intended change redraws its
 * pictures where they stand (`npm run stories -- --update <file>`). Git holds each one and its before, so this names them and copies
 * none: a reader takes the picture from the branch and its before from the merge base. It draws no story and builds no Storybook.
 *
 * The change's paths are the work's own since the merge base of HEAD and `--base`, as the factory's picture check reads them: its commits
 * along the first parent, and of a merge only its resolution, so a path a merged branch changed is not the work's; `--changed` names
 * them instead, each from the workspace root. A changed part that owes a story (`owesAStory`, `.storybook/ladder.ts`: the look's, and a
 * feature's that does more than compose parts, read from its source) and that no story reaches is bare, and refused, exit 1,
 * naming each and the story file to write beside it (`storiesTouched`, `touched.ts`): a story is touched when a file its imports reach,
 * through every import of the board's own (`src` and `.storybook`), is one of them, or a file every story is drawn in.
 *
 * It prints `{ "stories", "bare", "added", "changed", "removed" }` (and `matches` with `--targets`), `stories` the ids of the stories
 * the change reaches. Of the changed paths, each approved picture is `added` (the base has none), `changed`, or `removed`, by its name:
 * the story's id. One put back to the base's bytes is none of them.
 *
 * With `--targets <dir>`, each `target-<id>[-dark].png` there (`targets.ts`) is paired with its story's approved picture at the head;
 * a target naming no story, or the light theme, in which no story is pictured, is refused, exit 1. With `--out <dir>` besides, each
 * pair is written there as `match-<id>.png`, in Chromium, once the matches an earlier pass wrote there are cleared (`clearEarlier`), no
 * other file and no folder. Without `--out` it writes nothing.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { storyNameFromExport, toId } from 'storybook/internal/csf';
import type { StoryReach } from '../../../contracts/touched-stories.contract.ts';
import { APPROVED } from '../../../.storybook/approved.ts';
import { owesAStory, rungOf } from '../../../.storybook/ladder.ts';
import { composesOnly } from '../../composes.ts';
import { ownOf, reached } from '../../reach.ts';
import { storyModuleOf } from '../../stories.ts';
import { composeMatch, matchesOf, targetsOf, type Match } from './targets.ts';
import { storiesTouched } from './touched.ts';

/** The board's folder, from the workspace root. */
const BOARD = 'apps/web';

/** What Storybook draws every story in, from the workspace root. */
const PREVIEW = `${BOARD}/.storybook/preview.tsx`;

/** The folder of the parts more than one surface draws, from the workspace root. */
const SHARED = 'packages/ui/src/parts';

/** A story file, from the workspace root: of a shared part, or anywhere under the board's `src/components` but the vendored folders. */
const isStoryFile = (file: string) =>
  /^(?:apps\/web\/src\/components|packages\/ui\/src\/parts)\/.+\.stories\.tsx$/.test(file) &&
  !/^apps\/web\/src\/components\/(ui|ai-elements)\//.test(file);

/** The workspace root of the git repository `cwd` is in. */
const rootOf = (cwd: string) =>
  execFileSync('git', ['rev-parse', '--show-toplevel'], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

/** Runs git in `root`, its output as text; throws naming the command where it fails. */
const git = (root: string, args: readonly string[]) => {
  const ran = spawnSync('git', ['-c', 'core.quotePath=false', ...args], { cwd: root, encoding: 'utf8', maxBuffer: 64 << 20 });
  if (ran.status !== 0) throw new Refusal(`git ${args.join(' ')} failed (${(ran.stderr ?? '').trim() || ran.error?.message})`);
  return ran.stdout;
};

/** A refusal this tool ends on, exit 1, with what to do next. */
class Refusal extends Error {}

/**
 * The paths the work's own commits touched since `base`, once each: its commits along the first parent, and of a merge only what
 * differs from every parent (`--cc`), as the factory's picture check reads them.
 * @param root The workspace root.
 * @param base Where the work began: the merge base of HEAD and the base branch.
 */
const changedSince = (root: string, base: string) => [
  ...new Set(
    git(root, ['log', '--first-parent', '--cc', '--no-renames', '--format=', '--name-only', `${base}..HEAD`, '--'])
      .split('\n')
      .filter(Boolean),
  ),
];

/**
 * What every story is drawn in: Storybook's preview, each file of the board's own it imports, and the stylesheets those `@import`,
 * followed; none where the board has no preview. A module the preview imports is not followed, so a part behind a door it imports
 * reaches only the stories that import it.
 * @param root The workspace root.
 */
const drawnIn = (root: string) => {
  if (!fs.existsSync(path.join(root, PREVIEW))) return [];
  const drawn = [PREVIEW, ...ownOf(root, PREVIEW)];
  for (let at = 1; at < drawn.length; at++) {
    const file = drawn[at] ?? PREVIEW;
    if (file.endsWith('.css')) for (const next of ownOf(root, file)) if (!drawn.includes(next)) drawn.push(next);
  }
  return [...new Set(drawn)];
};

/**
 * What `story` reaches: itself, every file of the board's own its imports reach, followed through each such file's imports, and
 * `drawn`, what every story is drawn in.
 * @param root The workspace root.
 * @param story The story file, from the workspace root.
 * @param drawn What every story is drawn in (`drawnIn`).
 */
const reachOf = (root: string, story: string, drawn: readonly string[]) => {
  const reaches = reached(root, [story]);
  return { story, reaches: [...reaches, ...drawn.filter((file) => !reaches.includes(file))] } satisfies StoryReach;
};

/**
 * Storybook's id of each story of `source`, the story file's text: `toId(title, storyNameFromExport(name))` of each named export.
 * @param source The story file's text.
 */
export const idsOf = (source: string) => {
  const module = storyModuleOf(source);
  const title = module.title;
  return title === null ? [] : module.stories.map((story) => toId(title, storyNameFromExport(story.name)));
};

/**
 * Every story id of the workspace at `root`, read off its story files, in path order.
 * @param root The workspace root.
 */
export const knownIds = (root: string) => storyFiles(root).flatMap((file) => idsOf(fs.readFileSync(path.join(root, file), 'utf8')));

/**
 * The matches the targets in `dir` ask for; refuses where `dir` is no folder, a target names no story of the workspace at `root`, or
 * names the light theme.
 * @param root The workspace root.
 * @param dir The targets' folder.
 */
const matchesIn = (root: string, dir: string) => {
  if (!fs.statSync(dir, { throwIfNoEntry: false })?.isDirectory())
    throw new Refusal(`--targets ${dir} is no folder: name the folder the targets are in`);
  const { matches, unknown, light } = matchesOf(targetsOf(fs.readdirSync(dir)), knownIds(root));
  if (unknown.length > 0)
    throw new Refusal(
      `${unknown.length} target${unknown.length === 1 ? '' : 's'} name no story: ` +
        unknown.map((target) => `${target.file} (the nearest ids: ${target.nearest.join(', ')})`).join('; ') +
        '; rename each target-<story id>[-dark].png after a story the board holds',
    );
  if (light.length > 0)
    throw new Refusal(
      `${light.join(', ')} ${light.length === 1 ? 'names' : 'name'} the light theme, and a story is pictured in dark alone: ` +
        'rename it target-<story id>.png where it is of the dark theme, or take it out of the folder',
    );
  return matches satisfies Match[];
};

/** The story files of the workspace at `root`, in path order. */
const storyFiles = (root: string) =>
  git(root, ['ls-files', '--cached', '--others', '--exclude-standard', '--', BOARD, SHARED])
    .split('\n')
    .filter((file) => isStoryFile(file) && fs.existsSync(path.join(root, file)))
    .sort();

/** Whether the workspace at `root` holds `file` and it owes a story: a part of the look, or a feature that does more than compose parts. */
const owes = (root: string, file: string) =>
  rungOf(file) !== 'none' &&
  fs.existsSync(path.join(root, file)) &&
  owesAStory(rungOf(file), composesOnly(fs.readFileSync(path.join(root, file), 'utf8')));

/**
 * What `changed` touches of the stories of the workspace at `root`: the ids of each touched story file, in path order, and the bare
 * parts.
 * @param root The workspace root.
 * @param changed The paths the change touched, from the workspace root.
 */
const touchedOf = (root: string, changed: readonly string[]) => {
  const drawn = drawnIn(root);
  const reach = storyFiles(root).map((story) => reachOf(root, story, drawn));
  const owing = [...new Set(changed.filter((file) => owes(root, file)))];
  const touched = storiesTouched(changed, reach, owing);
  return { stories: touched.stories.flatMap((file) => idsOf(fs.readFileSync(path.join(root, file), 'utf8'))), bare: [...touched.bare] };
};

/** The approved pictures' folder, from the workspace root. */
const PICTURES = `${BOARD}/${APPROVED}/`;

/**
 * The name an approved picture goes by, from its path from the workspace root: its story's id; none for a path that is no approved
 * picture.
 * @param file A path from the workspace root.
 */
export const approvedName = (file: string) => {
  if (!file.startsWith(PICTURES) || !file.endsWith('.png')) return undefined;
  const id = file.slice(PICTURES.length, -'.png'.length);
  return id.includes('/') ? undefined : id;
};

/** Whether the tree at `commit` holds `file`. */
const heldAt = (root: string, commit: string, file: string) =>
  spawnSync('git', ['cat-file', '-e', `${commit}:${file}`], { cwd: root, stdio: 'ignore' }).status === 0;

/** The bytes of `file` at `commit`. */
const bytesAt = (root: string, commit: string, file: string) =>
  execFileSync('git', ['show', `${commit}:${file}`], { cwd: root, maxBuffer: 1 << 28 });

/**
 * The approved pictures among `changed`, each by its name and its path from the workspace root, sorted into those `base` has none of,
 * those the head has none of, and those whose bytes differ; one whose bytes are the base's is in none.
 * @param root The workspace root.
 * @param changed The paths the change touched, from the workspace root.
 * @param base The commit the change is read against; none where the paths were named, and every picture there counts as changed.
 */
const picturesOf = (root: string, changed: readonly string[], base: string | undefined) => {
  const sorted = { added: [], changed: [], removed: [] } as Record<'added' | 'changed' | 'removed', { name: string; file: string }[]>;
  for (const file of [...changed].sort()) {
    const name = approvedName(file);
    if (name === undefined) continue;
    const now = fs.existsSync(path.join(root, file));
    const was = base === undefined ? now : heldAt(root, base, file);
    if (!was && !now) continue;
    if (base !== undefined && was && now && bytesAt(root, base, file).equals(fs.readFileSync(path.join(root, file)))) continue;
    sorted[!was ? 'added' : !now ? 'removed' : 'changed'].push({ name, file });
  }
  return sorted;
};

/** A file a pass writes into `--out`: a target's match. */
const EARLIER = /^match-.+\.png$/;

/**
 * Removes from `out` each match an earlier pass wrote there (`EARLIER`), and no other file, no folder and nothing below it; a folder
 * not there yet holds none.
 * @param out The matches' folder, `--out`.
 */
const clearEarlier = (out: string) => {
  if (!fs.statSync(out, { throwIfNoEntry: false })?.isDirectory()) return;
  for (const entry of fs.readdirSync(out, { withFileTypes: true }))
    if (entry.isFile() && EARLIER.test(entry.name)) fs.rmSync(path.join(out, entry.name));
};

/** The words of a refusal of the arguments. */
const USAGE =
  'usage, from apps/web: node test/e2e/stories/changed.ts --base <ref> [--targets <dir> [--out <dir>]] [--changed <path>…]; it prints the ' +
  'stories reached, the bare parts and the approved pictures added, changed and removed as JSON, and writes only the matches of --targets, in --out';

/** The arguments `argv` gives: the flags, and the paths after `--changed`, which takes every path after it; refuses an unknown flag. */
function argsOf(argv: readonly string[]) {
  try {
    return parseArgs({
      args: [...argv],
      options: {
        base: { type: 'string' },
        out: { type: 'string' },
        targets: { type: 'string' },
        changed: { type: 'string', multiple: true },
      },
      allowPositionals: true,
    });
  } catch (err) {
    throw new Refusal(`${(err as Error).message}: ${USAGE}`);
  }
}

async function main() {
  const { values, positionals } = argsOf(process.argv.slice(2));
  const root = rootOf(process.cwd());
  if (positionals.length > 0 && values.changed === undefined) throw new Refusal(`a path is named after --changed: ${USAGE}`);
  if (values.base === undefined && values.changed === undefined) throw new Refusal(`name --base, or the paths with --changed: ${USAGE}`);
  if (values.out !== undefined && values.targets === undefined)
    throw new Refusal(`--out takes the matches of --targets alone, and the approved pictures are read from git: take --out off. ${USAGE}`);
  const mergeBase = values.base === undefined ? undefined : git(root, ['merge-base', 'HEAD', values.base]).trim();
  const named = values.changed === undefined ? undefined : [...values.changed, ...positionals];
  const changed = named ?? changedSince(root, mergeBase ?? 'HEAD');
  const { stories, bare } = touchedOf(root, changed);
  const pictures = picturesOf(root, changed, named === undefined ? mergeBase : undefined);
  const listed = {
    stories,
    bare,
    ...Object.fromEntries(Object.entries(pictures).map(([kind, list]) => [kind, list.map((one) => one.name)])),
  };
  const targetsDir = values.targets === undefined ? undefined : path.resolve(values.targets);
  const matches = targetsDir === undefined ? [] : matchesIn(root, targetsDir);
  process.stdout.write(`${JSON.stringify(targetsDir === undefined ? listed : { ...listed, matches })}\n`);
  if (bare.length > 0)
    throw new Refusal(
      `${bare.length} changed part${bare.length === 1 ? '' : 's'} no story reaches: ` +
        bare.map((file) => `${file} (write ${file.replace(/\.tsx$/, '.stories.tsx')}, a story a state)`).join(', '),
    );
  if (targetsDir === undefined || values.out === undefined) return 0;
  const out = path.resolve(values.out);
  clearEarlier(out);
  fs.mkdirSync(out, { recursive: true });
  if (matches.length === 0) return 0;
  const head = git(root, ['rev-parse', '--short', 'HEAD']).trim();
  const css = fs.readFileSync(path.join(root, 'packages', 'ui', 'theme', 'theme.css'), 'utf8');
  const browser = await (await import('playwright')).chromium.launch();
  try {
    for (const match of matches)
      await composeMatch(browser, {
        target: path.join(targetsDir, match.target),
        story: path.join(root, BOARD, match.story),
        head,
        css,
        out: path.join(out, match.match),
      });
  } finally {
    await browser.close();
  }
  return 0;
}

if (import.meta.main) {
  try {
    process.exitCode = await main();
  } catch (err) {
    if (!(err instanceof Refusal)) throw err;
    process.stderr.write(`changed: ${err.message}\n`);
    process.exitCode = 1;
  }
}
