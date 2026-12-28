/**
 * The board's ladder (`apps/web/CLAUDE.md`, *The ladder*): which rung a component stands on (`rungOf`), whether it owes
 * a story beside it (`owesAStory`), and whether Storybook's sidebar shows a story (`shelfTags`), each proved by
 * `contracts/story-ladder.contract.ts`. `main.ts` wraps Storybook's indexers with `shelved`, so the sidebar shows the stories of the
 * shared parts and the look alone and no story file says whether it is shown; `test/stories.ts` and `test/e2e/stories/changed.ts` ask
 * what owes a story.
 */
import path from 'node:path';
import type { Indexer } from 'storybook/internal/types';
import type { OwesAStory, RungOf, ShelfTags } from '../contracts/story-ladder.contract.ts';

/** The board's components, from the workspace root. */
const COMPONENTS = 'apps/web/src/components/';

/** The design system kit, from the workspace root. */
const KIT = 'packages/ui/src/ds/';

/** The parts more than one surface draws, from the workspace root. */
const SHARED = 'packages/ui/src/parts/';

/** The workspace root, from this file. */
const ROOT = path.resolve(import.meta.dirname, '..', '..', '..');

/**
 * The rung `file` stands on: the kit, a shared part, what is vendored in the board, the look, a feature, or none for what is no component.
 * @param file The path from the workspace root.
 */
export const rungOf: RungOf = (file) => {
  if (!file.endsWith('.tsx') || file.endsWith('.stories.tsx')) return 'none';
  if (file.startsWith(KIT)) return 'kit';
  if (file.startsWith(SHARED)) return 'shared';
  if (!file.startsWith(COMPONENTS)) return 'none';
  if (file.startsWith(COMPONENTS + 'ui/') || file.startsWith(COMPONENTS + 'ai-elements/')) return 'vendored';
  return file.startsWith(COMPONENTS + 'look/') ? 'look' : 'feature';
};

/**
 * Whether a component owes a story beside it.
 * @param rung The rung it stands on (`rungOf`).
 * @param composes Whether it only composes parts and holds no state (`composesOnly`, `test/composes.ts`).
 */
export const owesAStory: OwesAStory = (rung, composes) => rung === 'shared' || rung === 'look' || (rung === 'feature' && !composes);

/**
 * The tags Storybook is given for a story: its own, and last `!dev`, which takes it off the sidebar, where it is not shown there.
 * @param shown Whether the sidebar shows it.
 * @param tags The tags the story gives itself, its meta's among them.
 */
export const shelfTags: ShelfTags = (shown, tags) => (shown ? tags : [...tags, '!dev']);

/** The part the story file at `file`, an absolute path, is beside, from the workspace root. */
const partOf = (file: string) =>
  path
    .relative(ROOT, file)
    .split(path.sep)
    .join('/')
    .replace(/\.stories\.tsx$/, '.tsx');

/**
 * Storybook's indexers, each giving the stories it finds in a file the tags `shelfTags` says: a story of a shared part or of the look is
 * in the sidebar, and every other stays in the index alone, where the Vitest run and a story's own address find it.
 * @param indexers The indexers Storybook reads its story files by.
 */
export const shelved = (indexers: readonly Indexer[]) =>
  indexers.map((indexer) => ({
    ...indexer,
    createIndex: async (file, options) =>
      (await indexer.createIndex(file, options)).map((entry) => ({
        ...entry,
        tags: [...shelfTags(['shared', 'look'].includes(rungOf(partOf(file))), entry.tags ?? [])],
      })),
  })) satisfies Indexer[];
