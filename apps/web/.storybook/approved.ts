/**
 * The board's approved pictures: each story's picture in the dark theme, Nemia's default, `test/approved/<story id>.png`, committed in
 * git. A change that moves a story's look redraws its approved picture where it stands, by `npm run stories -- --update <file>`, in the
 * pinned place alone (`test/e2e/stories/pinned.ts`). The stories project compares every story against its picture (`compare.ts`), and
 * `test/approved.test.ts` refuses the folder while it owes a picture or holds a stray one (`unapprovedOf`, proved by
 * `contracts/approved-pictures.contract.ts`).
 *
 * No story is pictured in light, which the design system holds: the palette guard (`test/palette.test.ts`), the theme's contrast pairs
 * in both schemes (`packages/ui/test/theme-contrast.test.ts`) and the rendered contrast measure (`test/e2e/contrast.ts`).
 */
import type { UnapprovedOf } from '../contracts/approved-pictures.contract.ts';

/** The approved pictures' folder, from the board's folder. */
export const APPROVED = 'test/approved';

/**
 * The name a story's picture is compared under (`toMatchScreenshot`'s): its id cut at its `--` into two segments, since Vitest folds a
 * doubled dash of a name into one.
 * @param id Storybook's id of the story.
 */
export const pictureName = (id: string) => id.split('--').join('/');

/**
 * The file under `APPROVED` of the picture compared under `name` (`pictureName`), a suffix Vitest adds to its last segment kept.
 * @param name The name the picture was compared under.
 */
export const pictureFile = (name: string) => name.split('/').join('--');

/**
 * What the approved folder owes or holds astray.
 * @param stories The ids of the stories there are.
 * @param pictures The ids the pictures are named by.
 */
export const unapprovedOf: UnapprovedOf = (stories, pictures) => ({
  unpictured: stories.filter((id) => !pictures.includes(id)),
  stray: pictures.filter((id) => !stories.includes(id)),
});
