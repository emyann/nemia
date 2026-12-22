/**
 * Which of the board's stories a change touches, and which changed part no story reaches (`storiesTouched`, proved by
 * `contracts/touched-stories.contract.ts`): what `changed.ts` pictures and refuses. Pure: the paths, the reach and what owes a story
 * (`owesAStory`, `.storybook/ladder.ts`) are read by the caller.
 */
import type { StoriesTouched } from '../../../contracts/touched-stories.contract.ts';

/**
 * The stories `changed` touches, each story of `reach` whose imports reach a changed path, once each in the reach's order; and the
 * paths of `owing` no story reaches, once each in their order.
 * @param changed The paths the change touched, from the workspace root.
 * @param reach Each story file and every file of `src` its imports reach, itself among them.
 * @param owing The changed paths that owe a story.
 */
export const storiesTouched: StoriesTouched = (changed, reach, owing) => ({
  stories: reach.filter((one) => one.reaches.some((file) => changed.includes(file))).map((one) => one.story),
  bare: owing.filter((file) => reach.every((one) => !one.reaches.includes(file))),
});
