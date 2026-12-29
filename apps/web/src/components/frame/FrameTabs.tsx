import type { ReactNode } from 'react';
import { FRAME_AREA, FRAME_EDGE } from '@/lib/classes';
import { StripTabList } from '@/components/look';
import { tabsOf } from '@/components/nav/nav';
import { Tab, TabPanel, Tabs } from 'ui/ds';

/**
 * What the panel wears: no room of its own, and none of the kit's own entrance, since the page it holds comes in by itself
 * (`PageFade`), slid along the strip; what slides is cut at the panel's sides, so the page never scrolls sideways.
 */
const PANEL = 'overflow-x-clip py-0 motion-safe:transition-none motion-safe:data-entering:opacity-100';

/**
 * The frame's strip of tabs of the place whose tab's page this is, Settings' or the Library's (`tabsOf`), the kit's primary tabs under
 * the top bar and above the page at `path`, which it holds as `children` in the selected tab's panel; a page with one view is drawn
 * bare, without a strip. Each tab is a link to its own address, so a link and a reload open the same tab, and the root's
 * `RouterProvider` navigates it once, for a click and for Enter alike. The arrow keys move between the tabs without opening one
 * (`keyboardActivation="manual"`). The tabs size to their labels, and where they do not fit the strip has an arrow at each end
 * (`StripTabList`). The strip shares the content area's edges (`FRAME_AREA`). The panel adds no room of its own: the page keeps its own.
 */
export function FrameTabs({ path, children }: { path: string; children: ReactNode }) {
  const strip = tabsOf(path);
  if (strip === undefined) return children;
  return (
    <Tabs selectedKey={path} keyboardActivation="manual" className="flex-1">
      <div className={FRAME_EDGE}>
        <div className={FRAME_AREA}>
          <StripTabList label={strip.label}>
            {strip.tabs.map((tab) => (
              <Tab key={tab.to} id={tab.to} href={tab.to}>
                {tab.label}
              </Tab>
            ))}
          </StripTabList>
        </div>
      </div>
      <TabPanel id={path} className={PANEL}>
        {children}
      </TabPanel>
    </Tabs>
  );
}
