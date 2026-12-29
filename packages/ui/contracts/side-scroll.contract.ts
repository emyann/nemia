/**
 * What a box that holds more sideways than it shows decides (`src/facts/sideScroll.ts`), as its part asks it (`src/parts/SideScroll.tsx`):
 * whether it scrolls and which arrows lead somewhere, where each item it holds stands against what it shows, how far an arrow scrolls
 * it, and how wide the edges of a strip of tabs fade. Every length is in whole pixels of the box's own content, rounded by the caller,
 * so a fraction the browser keeps leaves up to `SLACK` between two that are the same.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** A box as it stands: how far it is scrolled, how wide it is, and how wide what it holds is. */
export type SideView = { readonly left: number; readonly room: number; readonly whole: number };

/** Whether the box scrolls, and whether more lies before and after what it shows: what its two arrows are drawn from. */
export type SideStands = { readonly scrolls: boolean; readonly before: boolean; readonly after: boolean };

/** Where one of the items a box holds starts and ends across what it holds. */
export type SideItem = { readonly from: number; readonly to: number };

/** Which way an arrow leads. */
export type SideWay = 'before' | 'after';

/** Where an item stands against what the box shows: whole in it, past one of its edges, or across both, wider than the box. */
export type SidePlace = 'shown' | 'across' | SideWay;

/** What rounding leaves between two lengths that are the same, in pixels. */
const SLACK = 1;

/** What stays in view across a press, so a person keeps their place, in pixels: about one narrow column. */
const KEPT = 48;

/** Whether `n` is a length of the page: a whole number, never below zero, well within what a double counts. */
const length = (n: number) => Number.isInteger(n) && n >= 0 && n <= 10_000_000;

/** Whether `at` is a box laid out, scrolled no further than it goes. */
const laidOut = (at: SideView) =>
  length(at.left) && length(at.room) && length(at.whole) && at.room > 0 && at.whole >= at.room && at.left <= at.whole - at.room;

/** Whether `item` stands somewhere across what the box holds. */
const within = (at: SideView, item: SideItem) => length(item.from) && length(item.to) && item.from < item.to && item.to <= at.whole;

/** Whether some of `item` lies past the edge the arrow `way` leads over. */
const past = (at: SideView, way: SideWay, item: SideItem) =>
  way === 'after' ? item.to > at.left + at.room + SLACK : item.from < at.left - SLACK;

const sideStandsSpec = spec<(at: SideView) => SideStands>({
  requires: ({ input: [at] }) => laidOut(at),
  ensures: {
    scrollsOnlyPastItsRoom: {
      description: 'A box scrolls exactly when what it holds is wider than it, by more than rounding',
      condition: ({ input: [at], output }) => output.scrolls === at.whole - at.room > SLACK,
    },
    noArrowWhereAllIsShown: {
      description: 'A box that shows all it holds has nothing before or after',
      condition: ({ output }) => output.scrolls || (!output.before && !output.after),
    },
    backOnceScrolled: {
      description: 'More lies before exactly once a box that scrolls has left its start',
      condition: ({ input: [at], output }) => !output.scrolls || output.before === at.left > 0,
    },
    onUntilItsEnd: {
      description: 'More lies after exactly until a box that scrolls is at its end, to the rounding',
      condition: ({ input: [at], output }) => !output.scrolls || output.after === at.whole - at.room - at.left > SLACK,
    },
    oneAlwaysLeads: {
      description: 'A box that scrolls has always an arrow that leads somewhere',
      condition: ({ output }) => !output.scrolls || output.before || output.after,
    },
  },
});

/** `sideStands`' type, which src/facts/sideScroll.ts takes. */
export type SideStandsOf = Implementation<typeof sideStandsSpec>;

const sidePlaceSpec = spec<(at: SideView, item: SideItem) => SidePlace>({
  requires: ({ input: [at, item] }) => laidOut(at) && within(at, item),
  ensures: {
    shownWhole: {
      description: 'An item is shown exactly where neither edge of the box cuts or hides it, so what is said to be in view is whole',
      condition: ({ input: [at, item], output }) => (output === 'shown') === (!past(at, 'before', item) && !past(at, 'after', item)),
    },
    pastTheEdgeItsArrowLeadsOver: {
      description: 'An item before or after is past that edge alone, so the arrow that leads there is the one that brings it',
      condition: ({ input: [at, item], output }) =>
        (output === 'before') === (past(at, 'before', item) && !past(at, 'after', item)) &&
        (output === 'after') === (past(at, 'after', item) && !past(at, 'before', item)),
    },
    acrossIsWider: {
      description: 'An item across both edges is wider than the box, which can never show it whole',
      condition: ({ input: [at, item], output }) => output !== 'across' || item.to - item.from > at.room,
    },
  },
});

/** `sidePlace`'s type, which src/facts/sideScroll.ts takes. */
export type SidePlaceOf = Implementation<typeof sidePlaceSpec>;

/** How far a press scrolls a box by its room: all of it but what is kept, or all of a box too narrow to keep that much. */
const reach = (room: number) => (room >= 2 * KEPT ? room - KEPT : room);

/** Whether a press brings `item`: there is one, and the box can show it whole. */
const brings = (at: SideView, item: SideItem | null): item is SideItem => item !== null && item.to - item.from <= at.room;

/** Where a press would scroll the box, were it to go on for ever both ways. */
const aim = (at: SideView, way: SideWay, item: SideItem | null) => {
  if (brings(at, item)) return way === 'after' ? item.from : item.to - at.room;
  return way === 'after' ? at.left + reach(at.room) : at.left - reach(at.room);
};

const sideToSpec = spec<(at: SideView, way: SideWay, item: SideItem | null) => number>({
  /** The item is the nearest past the edge the arrow leads over, or null for a box that marks no items. */
  requires: ({ input: [at, way, item] }) => laidOut(at) && (item === null || (within(at, item) && past(at, way, item))),
  ensures: {
    neverPastItsEnds: {
      description: 'A press never scrolls a box past its start or its end',
      condition: ({ input: [at], output }) => output >= 0 && output <= at.whole - at.room,
    },
    alwaysItsWay: {
      description: 'A press goes the way its arrow points wherever there is more that way',
      condition: ({ input: [at, way], output }) =>
        way === 'after' ? at.left === at.whole - at.room || output > at.left : at.left === 0 || output < at.left,
    },
    passesNothingOver: {
      description: 'Where a press goes by the room, no more than the room goes by, so nothing passes unseen',
      condition: ({ input: [at, , item], output }) => brings(at, item) || (output - at.left <= at.room && at.left - output <= at.room),
    },
    showsTheItemWhole: {
      description: 'The item a press brings stands whole in view after it',
      condition: ({ input: [at, , item], output }) => !brings(at, item) || (item.from >= output && item.to <= output + at.room),
    },
    asFarAsItMay: {
      description: 'A press goes as far as it may: the item it brings to the far edge, else the room less what is kept, or to the end',
      condition: ({ input: [at, way, item], output }) =>
        output === aim(at, way, item) || output === (way === 'after' ? at.whole - at.room : 0),
    },
    shortOnlyAtAnEnd: {
      description: 'It stops short of that only where an end comes first',
      condition: ({ input: [at, way, item], output }) => {
        const to = aim(at, way, item);
        return output === to || (way === 'after' ? to > at.whole - at.room : to < 0);
      },
    },
  },
});

/** `sideTo`'s type, which src/facts/sideScroll.ts takes. */
export type SideTo = Implementation<typeof sideToSpec>;

/** The most an edge fades over where more lies past it, in pixels: a tab's own room and the start of its label. */
const FADE = 48;

/** How wide each edge of a box fades, in pixels: 0 where nothing lies past it. */
export type SideFade = { readonly before: number; readonly after: number };

const sideFadeSpec = spec<(at: SideView) => SideFade>({
  requires: ({ input: [at] }) => laidOut(at),
  ensures: {
    noWiderThanWhatItHides: {
      description: 'An edge fades over no more than lies past it, so one with nothing past it is drawn whole',
      condition: ({ input: [at], output }) => output.before <= at.left && output.after <= at.whole - at.room - at.left,
    },
    noWiderThanAFade: {
      description: 'An edge never fades over more than a fade is wide, so what a strip shows is read',
      condition: ({ output }) => output.before <= FADE && output.after <= FADE,
    },
    wholeOnceThatMuchIsHidden: {
      description: 'An edge is short of a whole fade only where less than that lies past it, and then fades over all of what does',
      condition: ({ input: [at], output }) =>
        (output.before === FADE || output.before === at.left) && (output.after === FADE || output.after === at.whole - at.room - at.left),
    },
  },
});

/** `sideFade`'s type, which src/facts/sideScroll.ts takes. */
export type SideFadeOf = Implementation<typeof sideFadeSpec>;
