/**
 * How far the feed is dropped (agent-orchestrator, src/feed/floor.ts, `feedFloor`): the sweep asks it on each pass, folds the lines up
 * to the floor it answers into what the feed carries (`feed_folded`) and deletes them, in one transaction. Ids are handed out once and
 * in order, so a floor is a count: the lines after it are the newest. The room past what is kept (`slack`) is what makes a drop take
 * many lines at once, since each one writes the whole fold again. Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** Where the feed stands: the id of the last line dropped (0 for none) and of the last line written (0 for none). */
export type FeedSpan = { readonly floor: number; readonly end: number };

/** How much of the feed is kept: the newest `lines` after a drop, and how many more may stand before the next (`slack`). */
export type FeedRoom = { readonly lines: number; readonly slack: number };

/** Whether `n` is a whole number from 0 that a double holds exactly, as a row's id is. */
const whole = (n: number) => Number.isSafeInteger(n) && n >= 0;

/** More lines than any store is asked to keep, so that a room's sum is exact. */
const MOST = 1_000_000_000;

/** Whether the feed holds no more lines than it has room for. */
const fits = (span: FeedSpan, room: FeedRoom) => span.end - span.floor <= room.lines + room.slack;

const feedFloorSpec = spec<(span: FeedSpan, room: FeedRoom) => number>({
  requires: ({ input: [span, room] }) =>
    whole(span.floor) &&
    whole(span.end) &&
    span.floor <= span.end &&
    whole(room.lines) &&
    whole(room.slack) &&
    room.lines <= MOST &&
    room.slack <= MOST,
  ensures: {
    nothingGoesWhileItFits: {
      description: 'A feed that holds no more than its lines and its slack drops nothing: its floor stays',
      condition: ({ input: [span, room], output }) => !fits(span, room) || output === span.floor,
    },
    theNewestLinesStay: {
      description: 'A feed past its room keeps exactly its newest lines',
      condition: ({ input: [span, room], output }) => fits(span, room) || span.end - output === room.lines,
    },
    neverBack: {
      description: 'A floor never moves back, so a line dropped is never said to be there',
      condition: ({ input: [span], output }) => output >= span.floor,
    },
  },
});

/** `feedFloor`'s type, which `src/feed/floor.ts` takes: the id up to which the feed's lines are dropped now. */
export type FeedFloorOf = Implementation<typeof feedFloorSpec>;
