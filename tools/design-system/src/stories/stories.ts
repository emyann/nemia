/**
 * The board's story files as its Storybook finds them (`.storybook/main.ts`: every `*.stories.tsx` in a folder of `src/components` but
 * `ui/` and `ai-elements/`, and every one beside a shared part, `packages/ui/src/parts`): its title, its group (the title's first word),
 * its base name and the stories it exports, in the order it writes them. The script exports the component each is named for; only a
 * file of the look or of the shared parts is a card of the artifact (`hasCard`).
 */
import fs from 'node:fs';
import path from 'node:path';
import { REPO, SRC, UI_SRC } from '../paths.ts';

/** A story file's name ends so. */
export const STORY = /\.stories\.tsx$/;

/** The folders of `src/components` Storybook leaves out. */
const LEFT_OUT = new Set(['ui', 'ai-elements']);

/** The groups a story file's title opens with, in the order the artifact's text lists those that hold a card. */
export const GROUPS = ['Look', 'Frame', 'Run', 'Factory', 'Store', 'Pages'] as const;

/** A board story file. */
export type BoardStory = {
  readonly file: string;
  readonly base: string;
  readonly title: string;
  readonly group: string;
  readonly stories: readonly string[];
};

/**
 * The names a story file exports as stories, in the order it writes them.
 * @param text the story file's source.
 */
export const storyNames = (text: string) => [...text.matchAll(/^export const ([A-Za-z0-9_]+)/gm)].map(([, name]) => name ?? '');

/**
 * Every story file of `components` that Storybook reads, sorted.
 * @param components the board's `src/components` folder.
 */
export const storyFiles = (components: string) =>
  fs
    .readdirSync(components, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !LEFT_OUT.has(entry.name))
    .flatMap((entry) =>
      fs
        .readdirSync(path.join(components, entry.name), { recursive: true, withFileTypes: true })
        .filter((file) => file.isFile() && STORY.test(file.name))
        .map((file) => path.join(file.parentPath, file.name)),
    )
    .toSorted();

/** The folder of the parts more than one surface draws. */
const PARTS = path.join(UI_SRC, 'parts');

/** The folder of the look's own parts. */
const LOOK = path.join(SRC, 'components', 'look');

/**
 * Whether a story file is a card of the artifact: one of the look's or of the shared parts', never a feature's or a page's.
 * @param story the story file, by its path.
 */
export const hasCard = (story: Pick<BoardStory, 'file'>) => [LOOK, PARTS].includes(path.dirname(story.file));

/** Every story file the board's Storybook reads: its own, then the shared parts'. */
export const storybookFiles = () => [
  ...storyFiles(path.join(SRC, 'components')),
  ...fs
    .readdirSync(PARTS)
    .filter((name) => STORY.test(name))
    .toSorted()
    .map((name) => path.join(PARTS, name)),
];

/**
 * One story file as the build reads it: refused when its title names no group the artifact knows.
 * @param file the story file's path.
 */
const boardStoryOf = (file: string) => {
  const text = fs.readFileSync(file, 'utf8');
  const title = new RegExp(`title: *'((?:${GROUPS.join('|')})/[^']+)'`).exec(text)?.[1];
  if (title === undefined)
    throw new Error(`${path.relative(REPO, file)}: its meta's title names no group of ${GROUPS.join(', ')}: give it one, as 'Run/<Name>'`);
  return {
    file,
    base: path.basename(file).replace(STORY, ''),
    title,
    group: title.split('/')[0] ?? '',
    stories: storyNames(text),
  } satisfies BoardStory;
};

/** Every board story file; refused when two share a base name, since the script's export and the card are named by it. */
export const boardStories = () => {
  const stories = storybookFiles().map(boardStoryOf);
  const seen = new Set<string>();
  for (const story of stories) {
    if (seen.has(story.base))
      throw new Error(
        `two story files are named ${story.base}.stories.tsx: rename one, since the script's export and the card are named by it`,
      );
    seen.add(story.base);
  }
  return stories;
};
