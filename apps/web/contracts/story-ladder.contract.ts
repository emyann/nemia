/**
 * The board's ladder (apps/web, `.storybook/ladder.ts`): which rung a component stands on, whether it owes a story beside it, whether a
 * story beside it is unearned, and whether Storybook's sidebar shows it. And two readings of a story file: whether it holds more stories
 * than one part's states come to, and which names of a team a story is named by.
 *
 * The rungs, lowest first: the `kit` (`packages/ui/src/ds`), the design system's own primitives; the `shared` parts
 * (`packages/ui/src/parts`), Nemia's parts that reach more than one surface; the `look` (`components/look`), Nemia's parts the board alone
 * draws, from their props alone; and the `feature`s, every other folder of the board's components, which may read the api. What is
 * `vendored` (shadcn's `components/ui`, `components/ai-elements`) is no rung to build on, and a file outside the kit, the shared parts and
 * the board's `src/components`, a story or a file that is no component (`.ts`, `.css`) stands on `none`.
 *
 * A shared part and a part of the look always owe a story, since the sidebar shows both. A feature owes one unless it only composes parts
 * and holds no state, which the caller reads from its source (`composesOnly`, `test/composes.ts`) and hands in.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** Where a file of the board stands. */
export type Rung = 'kit' | 'shared' | 'vendored' | 'look' | 'feature' | 'none';

/** The board's components, from the workspace root. */
const COMPONENTS = 'apps/web/src/components/';

/** The design system kit, from the workspace root. */
const KIT = 'packages/ui/src/ds/';

/** The parts more than one surface draws, from the workspace root. */
const SHARED = 'packages/ui/src/parts/';

/** Whether `file` is a component: a `.tsx` of the kit, of the shared parts or under the board's `src/components` that is no story. */
const isPart = (file: string) =>
  (file.startsWith(KIT) || file.startsWith(SHARED) || file.startsWith(COMPONENTS)) &&
  file.endsWith('.tsx') &&
  !file.endsWith('.stories.tsx');

/** Whether `file` lies in `folder` of `src/components`. */
const within = (file: string, folder: string) => file.startsWith(COMPONENTS + folder + '/');

const rungOfSpec = spec<(file: string) => Rung>({
  ensures: {
    noComponentStandsNowhere: {
      description: 'A file stands on no rung exactly when it is no component of the kit, the shared parts or the board',
      condition: ({ input: [file], output }) => (output === 'none') === !isPart(file),
    },
    theKitIsItsFolder: {
      description: "A component is the kit's exactly when it lies in the kit's folder",
      condition: ({ input: [file], output }) => (output === 'kit') === (isPart(file) && file.startsWith(KIT)),
    },
    theSharedPartsAreTheirFolder: {
      description: "A component is a shared part exactly when it lies in the package's folder of parts",
      condition: ({ input: [file], output }) => (output === 'shared') === (isPart(file) && file.startsWith(SHARED)),
    },
    theLookIsItsFolder: {
      description: "A component is the look's exactly when it lies in the look's folder",
      condition: ({ input: [file], output }) => (output === 'look') === (isPart(file) && within(file, 'look')),
    },
    besideTheKitIsVendored: {
      description: "A component is vendored exactly when it lies in shadcn's folder or in ai-elements",
      condition: ({ input: [file], output }) =>
        (output === 'vendored') === (isPart(file) && (within(file, 'ui') || within(file, 'ai-elements'))),
    },
  },
});
export type RungOf = Implementation<typeof rungOfSpec>;

const owesAStorySpec = spec<(rung: Rung, composes: boolean) => boolean>({
  ensures: {
    whatTheSidebarShowsAlwaysOwes: {
      description: 'A shared part and a part of the look owe a story, whatever they hold: the sidebar shows them',
      condition: ({ input: [rung], output }) => (rung !== 'shared' && rung !== 'look') || output,
    },
    aFeatureOwesForItsStates: {
      description: 'A feature owes a story exactly when it does more than compose parts',
      condition: ({ input: [rung, composes], output }) => rung !== 'feature' || output === !composes,
    },
    nothingElseOwes: {
      description: 'A vendored file, the kit and what is no component owe none',
      condition: ({ input: [rung], output }) => rung === 'shared' || rung === 'look' || rung === 'feature' || !output,
    },
  },
});
export type OwesAStory = Implementation<typeof owesAStorySpec>;

const shelfTagsSpec = spec<(shown: boolean, tags: readonly string[]) => readonly string[]>({
  ensures: {
    aShownStoryKeepsItsTags: {
      description: 'A story the sidebar is to show keeps the tags it gives itself',
      condition: ({ input: [shown, tags], output }) =>
        !shown || (output.length === tags.length && tags.every((tag, at) => output.at(at) === tag)),
    },
    everyOtherIsHiddenLast: {
      description: 'Every other story is hidden by its last tag, which no tag of its own can undo',
      condition: ({ input: [shown], output }) => shown || (output.length > 0 && output.at(-1) === '!dev'),
    },
    noTagIsLost: {
      description: 'A hidden story keeps each tag it gives itself, in its order, before the one that hides it',
      condition: ({ input: [shown, tags], output }) =>
        shown || (output.length === tags.length + 1 && tags.every((tag, at) => output.at(at) === tag)),
    },
  },
});
export type ShelfTags = Implementation<typeof shelfTagsSpec>;

const crowdedSpec = spec<(stories: readonly string[], most: number) => readonly string[]>({
  requires: ({ input: [, most] }) => most >= 1,
  ensures: {
    withinTheMostNoneIsNamed: {
      description: 'A story file of no more stories than the most names none',
      condition: ({ input: [stories, most], output }) => stories.length > most || output.length === 0,
    },
    pastTheMostEachIsNamed: {
      description: 'Past the most, every story of the file is named, in its order, so taking one away cuts one line of the baseline',
      condition: ({ input: [stories, most], output }) =>
        stories.length <= most || (output.length === stories.length && stories.every((story, at) => output.at(at) === story)),
    },
  },
});
export type Crowded = Implementation<typeof crowdedSpec>;

const teamNamesInSpec = spec<(story: string, names: readonly string[]) => readonly string[]>({
  ensures: {
    namedExactlyWhereWhole: {
      description: "A team's name is found exactly where it stands whole in the story's name: `build` in `build-m`, never in `rebuilding`",
      condition: ({ input: [story, names], output }) =>
        names.every((name) => output.includes(name) === ('-' + story + '-').includes('-' + name + '-')),
    },
    onlyTheTeams: {
      description: "Only the team's names are found",
      condition: ({ input: [, names], output }) => output.every((name) => names.includes(name)),
    },
  },
});
export type TeamNamesIn = Implementation<typeof teamNamesInSpec>;
