/**
 * The way a page comes as the person moves to it (`pageWayOf`, `src/lib/motion.ts`), by the board's motion rule (`DESIGN.md`,
 * *Motion*): along the strip of tabs that holds both pages, the way the person went, and rising from anywhere else. The frame's root
 * asks it as the page drawn changes, and hands the answer to the look's `PageFade`.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { PageWay } from './motion.contract.ts';

/** Whether both pages are tabs of the strip, and are not the same one. */
const alongTabs = (tabs: readonly string[], from: string, to: string) => tabs.includes(from) && tabs.includes(to) && from !== to;

/** Where a page stands in the strip, from 0. */
const placeOf = (tabs: readonly string[], page: string) => tabs.findIndex((tab) => tab === page);

const pageWayOfSpec = spec<(tabs: readonly string[], from: string, to: string) => PageWay>({
  ensures: {
    elsewhereRises: {
      description: 'A page that is no other tab of the strip the person was on rises',
      condition: ({ input: [tabs, from, to], output }) => alongTabs(tabs, from, to) || output === 'rise',
    },
    laterTabsComeForward: {
      description: 'A tab after the one the person was on comes forward',
      condition: ({ input: [tabs, from, to], output }) =>
        !alongTabs(tabs, from, to) || placeOf(tabs, to) < placeOf(tabs, from) || output === 'forward',
    },
    earlierTabsComeBack: {
      description: 'A tab before the one the person was on comes back',
      condition: ({ input: [tabs, from, to], output }) =>
        !alongTabs(tabs, from, to) || placeOf(tabs, to) > placeOf(tabs, from) || output === 'back',
    },
  },
});
export type PageWayOf = Implementation<typeof pageWayOfSpec>;
