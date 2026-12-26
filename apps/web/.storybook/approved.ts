/**
 * The board's approved pictures: each story's picture in the dark theme, Nemia's default, `test/approved/<story id>.png`, and each
 * light canary's in the light theme besides, `test/approved/light/<story id>.png`, committed in git. A change that moves a story's
 * look redraws its approved picture where it stands, by `npm run stories -- --update <file>`, or draws the new one as a candidate beside
 * it, `test/candidates/<picture>.png`, by `npm run stories -- --candidates`, both in the pinned place alone
 * (`test/e2e/stories/pinned.ts`); an approval, `test/e2e/stories/approve.ts`, moves the candidates a review named over the approved
 * pictures (`approvalOf`, proved by `contracts/approve-candidates.contract.ts`). The stories project compares every story against its
 * picture (`compare.ts`), and `test/approved.test.ts` refuses the folder while it owes a picture or holds a stray one (`unapprovedOf`,
 * proved by `contracts/approved-pictures.contract.ts`).
 *
 * Light is held by the design system rather than a picture of every story: the palette guard (`test/palette.test.ts`), the theme's
 * contrast pairs in both schemes (`test/theme-contrast.test.ts`) and the rendered contrast measure (`test/e2e/contrast.ts`). The canaries
 * are the stories that draw what the board writes for one scheme outside the theme's roles: the run's `dark:` grounds
 * (`look/run.recipe.ts`), the grain's own media rule, the sticker's breakdown and the agent's plate (`agent/AgentParts.tsx`), one
 * dense page, and the gate, where a person decides.
 */
import type { ApprovalOf } from '../contracts/approve-candidates.contract.ts';
import type { UnapprovedOf } from '../contracts/approved-pictures.contract.ts';
import type { Scheme } from './scheme.ts';

/** The approved pictures' folder, from the board's folder. */
export const APPROVED = 'test/approved';

/** The candidate pictures' folder, from the board's folder: the same names as under `APPROVED`. */
export const CANDIDATES = 'test/candidates';

/** The folder of the light canaries' pictures, under `APPROVED`. */
export const LIGHT = 'light';

/** The stories also approved in the light theme, by Storybook's id. */
export const LIGHT_CANARIES: readonly string[] = [
  'look-run--every-state',
  'run-blocked--several',
  'run-blocked--second-refused',
  'frame-sidebar--factory-runs',
  'look-factorymark--every-state',
  'look-stattile--with-a-breakdown',
  'pages-runs--every-state',
  'pages-agent--yours',
  'pages-home--busy',
  'look-diff--words',
  'look-foragainst--wide',
  'look-foragainst--narrow',
  'look-fileview--narrow',
  'look-fileview--wide',
  'look-graphmark--alone-m',
  'look-graphmark--states',
  'look-graphmark--at-work-m',
  'pages-workflows--in-a-factory',
  'pages-workflow--shaped',
  'run-gate--cards',
  'run-gate--questions',
  'run-gatehandson--gate-view',
  'run-gatehandson--gate-view-narrow',
  'run-gatehandson--empty-field',
  'run-gatehandson--empty-field-narrow',
  'run-counted--wide',
  'run-counted--narrow',
  'run-runowes--waiting-on-setup',
  'run-runowes--due',
  'run-runowes--kept-unsaved',
  'run-runowes--late-duty',
  'run-runowes--late-failed',
  'run-runowes--no-program',
  'run-runowes--owes-nothing',
  'run-runowes--asking',
  'run-runowes--skipped',
  'run-runowes--skip-refused',
];

/**
 * The name a story's picture is compared under in `theme` (`toMatchScreenshot`'s): its id cut at its `--` into two segments, since
 * Vitest folds a doubled dash of a name into one, under `light/` for the light theme.
 * @param id Storybook's id of the story.
 * @param theme The theme the picture is drawn in.
 */
export const pictureName = (id: string, theme: Scheme) => `${theme === 'light' ? `${LIGHT}/` : ''}${id.split('--').join('/')}`;

/**
 * The file under `APPROVED` of the picture compared under `name` (`pictureName`), a suffix Vitest adds to its last segment kept.
 * @param name The name the picture was compared under.
 */
export const pictureFile = (name: string) => {
  const parts = name.split('/');
  const light = parts.length > 2 && parts[0] === LIGHT;
  return `${light ? `${LIGHT}/` : ''}${parts.slice(light ? 1 : 0).join('--')}`;
};

/**
 * What the approved folder owes or holds astray.
 * @param stories The ids of the stories there are.
 * @param dark The ids the dark pictures are named by.
 * @param light The ids the light pictures are named by.
 * @param canaries The light canaries.
 */
export const unapprovedOf: UnapprovedOf = (stories, dark, light, canaries) => ({
  unpictured: stories.filter((id) => !dark.includes(id)),
  stray: dark.filter((id) => !stories.includes(id)),
  lightUnpictured: canaries.filter((id) => !light.includes(id)),
  lightStray: light.filter((id) => !canaries.includes(id)),
  notAStory: canaries.filter((id) => !stories.includes(id)),
});

/**
 * What an approval of the candidates does.
 * @param named The pictures the review named, each from its closeout's candidate path.
 * @param held The pictures the tree holds a candidate of.
 * @param inPlace The pictures with no candidate left whose approved picture already holds what their candidate held.
 */
export const approvalOf: ApprovalOf = (named, held, inPlace) => {
  const unknown = named.filter((one) => !held.includes(one) && !inPlace.includes(one));
  const settled = named.filter((one) => !held.includes(one) && inPlace.includes(one));
  const unnamed = held.filter((one) => !named.includes(one));
  const approved = unknown.length === 0 && unnamed.length === 0;
  return { kind: approved ? 'approve' : 'refused', move: approved ? held : [], unknown, settled, unnamed };
};
