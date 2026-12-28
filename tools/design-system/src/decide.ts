/**
 * The seven decisions of the producer (`contracts/produce.contract.ts`): what becomes of a story, when its turn to be measured is over,
 * why a drawn cell fails the build, whether the artifact holds a card, which caps of the artifact a build passed, which it is close to,
 * and what became of one path against the last build.
 */
import type {
  Cap,
  CapsNear,
  CapsPassed,
  CellFaultOf,
  FileChangeOf,
  HoldsCard,
  StoryFateOf,
  TurnOver,
} from '../contracts/produce.contract.ts';
import { FILES_CAP, LEAST_DRAWN, MOST_COVERED, SCRIPT_CAP, STYLESHEET_CAP, TURN_LONGEST, TURN_QUIET } from './limits.ts';

/** A story tagged `network` is left out, then one tagged `overlay`; one that names MSW handlers and says neither is refused; else drawn. */
export const storyFate: StoryFateOf = (story) => {
  if (story.tags.includes('network')) return 'network';
  if (story.tags.includes('overlay')) return 'overlay';
  return story.msw ? 'undeclared' : 'card';
};

/** Whether a story's turn is over: it drew, waits on nothing and has been quiet long enough, or it has lasted the longest a turn may. */
export const turnOver: TurnOver = (turn) => turn.elapsed >= TURN_LONGEST || (turn.drawn && !turn.waiting && turn.quiet >= TURN_QUIET);

/** Whether the artifact holds a card: the kit's and the cover always, a page that never reported, else a board file that drew a story. */
export const holdsCard: HoldsCard = ({ rooted, fates }) => !rooted || fates === undefined || fates.includes('card');

/** The first fault of a drawn cell, in the contract's order, or null when it drew its state. */
export const cellFault: CellFaultOf = (cell) => {
  if (cell.threw !== null) return 'threw';
  if (cell.height < LEAST_DRAWN) return 'draws-nothing';
  if (cell.covered > MOST_COVERED) return 'covers-card';
  if (cell.asked > 0 && cell.waiting) return 'waits-on-network';
  return cell.apiPicture ? 'api-picture' : null;
};

/** Each cap a build passed: the script's bytes, the stylesheet's bytes, the count of files. */
export const capsPassed: CapsPassed = (measured) => {
  const passed: Cap[] = [];
  if (measured.scriptBytes > SCRIPT_CAP) passed.push('script');
  if (measured.stylesheetBytes > STYLESHEET_CAP) passed.push('stylesheet');
  if (measured.files > FILES_CAP) passed.push('files');
  return passed;
};

/** Whether `held` is within `cap` with under a twentieth of the cap left. */
const nearlyFull = (held: number, cap: number) => held <= cap && (cap - held) * 20 < cap;

/** Each cap a build is within with under a twentieth of it left, so the next build to grow is told before it is refused. */
export const capsNear: CapsNear = (measured) => {
  const near: Cap[] = [];
  if (nearlyFull(measured.scriptBytes, SCRIPT_CAP)) near.push('script');
  if (nearlyFull(measured.stylesheetBytes, STYLESHEET_CAP)) near.push('stylesheet');
  if (nearlyFull(measured.files, FILES_CAP)) near.push('files');
  return near;
};

/** A path's change from its hash in the last build to its hash in this one, each undefined where that build holds none. */
export const fileChange: FileChangeOf = (before, after) => {
  if (before === undefined) return 'added';
  if (after === undefined) return 'removed';
  return before === after ? 'same' : 'changed';
};
