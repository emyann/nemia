import { useContext, useRef, type ReactNode } from 'react';
import { TabListStateContext } from 'react-aria-components';
import { TabList } from 'ui/ds';
import { TabsRecipeContext } from 'ui/ds/components/Tabs';
import { SideEnds } from 'ui/parts';
import { stripTabsRecipe } from './tabs.recipe';

/**
 * The line the kit draws under a list of tabs, in the board's hairline ink and on the whole strip, so it runs under the arrows too and
 * stays as the tabs scroll.
 */
const DIVIDED =
  "relative after:pointer-events-none after:absolute after:inset-x-0 after:bottom-0 after:h-px after:bg-outline-variant after:content-['']";

/** The kit's own room at each end of a tab (its `px-4`), in pixels: the empty room after the last tab's word. */
const TAB_ROOM = 16;

/**
 * The list of a set of the kit's tabs that size to their labels, in place of its `TabList` with `isScrollable`: where the tabs do not fit,
 * an arrow stands at each end of their own line, which grows no taller, and the open tab is always in view.
 * @param props.label What the tabs are, as a screen reader names them.
 * @param props.children The tabs.
 */
export function StripTabList({ label, children }: { label: string; children: ReactNode }) {
  const list = useRef<HTMLElement | null>(null);
  const open = useContext(TabListStateContext)?.selectedKey ?? null;
  return (
    <SideEnds box={list} items='[role="tab"]' held='[role="tab"][aria-selected="true"]' heldKey={open} spare={TAB_ROOM} className={DIVIDED}>
      <div
        ref={(holder) => {
          list.current = holder?.querySelector<HTMLElement>('[role="tablist"]') ?? null;
        }}
      >
        <TabsRecipeContext.Provider value={stripTabsRecipe}>
          <TabList isScrollable aria-label={label} className="after:hidden">
            {children}
          </TabList>
        </TabsRecipeContext.Provider>
      </div>
    </SideEnds>
  );
}
