/**
 * The two tabs of the Runs page, In flight and Finished, by the page's address (apps/web, src/lib/runsTab.ts): which one is open
 * (`runsTab`), the address a press on a tab writes (`runsTabPressed`), and the one the label tag's cross writes (`runsUnlabelled`).
 * The address holds `tab=finished`, the pager's trail through the finished runs (`older`) and the label selector (`l`). In flight is the
 * page as it opens, so no address spells it. A trail alone, as every link written before the tabs has it, opens Finished; and Finished
 * is always named in what a press writes, since the pager's Newer drops the trail on its way back to the first page and must not land
 * on In flight. What the address holds that is not of these three, the open bar, is the route's to keep, and a test's to hold.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** A tab of the Runs page. */
export type RunsTab = 'in-flight' | 'finished';

/** What the Runs page's address says of the list: the tab where it is Finished, the trail of the page of it shown, the label selector. */
export type RunsPlace = { tab?: 'finished' | undefined; older?: string | undefined; l?: string | undefined };

/** Whether an address opens Finished: it names it, or holds a trail through the finished runs. */
const opensFinished = (at: RunsPlace) => at.tab === 'finished' || at.older !== undefined;

const runsTabSpec = spec<(at: RunsPlace) => RunsTab>({
  ensures: {
    aTrailOpensFinished: {
      description: 'An address that holds a trail through the finished runs opens Finished, whether or not it names the tab',
      condition: ({ input: [at], output }) => (at.older !== undefined ? output === 'finished' : true),
    },
    namedOpensFinished: {
      description: 'An address that names Finished opens it',
      condition: ({ input: [at], output }) => (at.tab === 'finished' ? output === 'finished' : true),
    },
    inFlightOtherwise: {
      description: 'Any other address, a label filter or none, opens In flight',
      condition: ({ input: [at], output }) => (opensFinished(at) ? true : output === 'in-flight'),
    },
  },
});
export type RunsTabOf = Implementation<typeof runsTabSpec>;

const runsTabPressedSpec = spec<(at: RunsPlace, tab: RunsTab) => RunsPlace>({
  ensures: {
    opensThePressed: {
      description: 'The address a press writes opens the tab pressed, from any address',
      condition: ({ input: [, tab], output }) => opensFinished(output) === (tab === 'finished'),
    },
    finishedIsNamed: {
      description: 'Finished is named in the address, so the first page, which has no trail, is still on it',
      condition: ({ input: [, tab], output }) => (tab === 'finished' ? output.tab === 'finished' : true),
    },
    theTrailStaysOnFinished: {
      description: 'Finished pressed where it is open keeps the page of it shown',
      condition: ({ input: [at, tab], output }) => (tab === 'finished' ? output.older === at.older : true),
    },
    theLabelStays: {
      description: 'A press on a tab keeps the label filter',
      condition: ({ input: [at], output }) => output.l === at.l,
    },
  },
});
export type RunsTabPressed = Implementation<typeof runsTabPressedSpec>;

const runsUnlabelledSpec = spec<(at: RunsPlace) => RunsPlace>({
  ensures: {
    noLabel: {
      description: 'The cross takes the label filter off',
      condition: ({ output }) => output.l === undefined,
    },
    theTabStays: {
      description: 'The tab open stays open, also where only a trail said it was Finished',
      condition: ({ input: [at], output }) => opensFinished(output) === opensFinished(at),
    },
    fromTheFirstPage: {
      description: 'The trail goes with the label: its tokens are places in the list the label kept',
      condition: ({ output }) => output.older === undefined,
    },
  },
});
export type RunsUnlabelled = Implementation<typeof runsUnlabelledSpec>;
