import { useContext, type ReactNode } from 'react';
import { TabListStateContext } from 'react-aria-components';
import { Tab, TabList, TabPanel, Tabs } from 'ui/ds';
import { TabsRecipeContext } from 'ui/ds/components/Tabs';
import { CountWord } from './SectionHead';
import { chipTabsRecipe } from './tabs.recipe';

/** One tab of `SectionTabs`: its id, its count and its word on the chip, and what it opens. */
export type SectionTab<Id extends string> = { id: Id; count: number; word: string; content: ReactNode };

/**
 * What stands at the row's end, drawn once: React Aria first draws all that `Tabs` holds in a hidden tree, to read the tabs out of it,
 * where there is no state yet.
 */
function AtEnd({ children }: { children: ReactNode }) {
  return useContext(TabListStateContext) === null ? null : children;
}

/**
 * A page's sections as tabs in one place: each tab the section's count chip (`SectionHead`'s), the open one light grey whichever it is and
 * at zero too, over what it holds. The kit's tabs: one tab stop, the arrow keys moving the focus, Enter or Space opening. `label` names the
 * row, `open` is the id of the open tab and `onOpen` is told another. `end` stands at the row's right, and under the tabs where the room
 * runs out, so the tabs keep their place whether it is there or not. `beside` stands right after the tabs, where it changes how
 * the open one is read (a list or a graph), and wraps under them where the room runs out. `fills` has the open tab's
 * panel take the height left.
 */
export function SectionTabs<Id extends string>({
  label,
  open,
  onOpen,
  beside,
  end,
  fills = false,
  tabs,
}: {
  label: string;
  open: Id;
  onOpen: (id: Id) => void;
  beside?: ReactNode;
  end?: ReactNode;
  fills?: boolean;
  tabs: readonly SectionTab<Id>[];
}) {
  const list = (
    <TabList aria-label={label}>
      {tabs.map(({ id, count, word }) => (
        <Tab key={id} id={id} data-count-chip={count} data-count-tone={id === open ? 'rest' : 'quiet'}>
          <CountWord count={count} word={word} />
        </Tab>
      ))}
    </TabList>
  );
  return (
    <TabsRecipeContext.Provider value={chipTabsRecipe}>
      <Tabs
        variant="chips"
        className={fills ? 'flex flex-1 flex-col' : undefined}
        selectedKey={open}
        keyboardActivation="manual"
        onSelectionChange={(key) => {
          const next = tabs.find((tab) => tab.id === key);
          if (next) onOpen(next.id);
        }}
      >
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
          {beside === undefined ? (
            list
          ) : (
            <div className="flex min-w-0 flex-wrap items-center gap-x-5 gap-y-3">
              {list}
              <AtEnd>{beside}</AtEnd>
            </div>
          )}
          <AtEnd>{end}</AtEnd>
        </div>
        {tabs.map(({ id, content }) => (
          <TabPanel key={id} id={id} className={fills ? 'flex flex-1 flex-col' : undefined}>
            {content}
          </TabPanel>
        ))}
      </Tabs>
    </TabsRecipeContext.Provider>
  );
}
