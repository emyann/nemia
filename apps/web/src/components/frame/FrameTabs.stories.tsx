import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { FrameTabs } from './FrameTabs';

/** What a story of the strip draws: the page at `path`, standing in for the page the frame holds under it. */
type Args = { path: string; width?: number };

/** The strip over a page at `path` that says which it is, as wide as a page's column (`width`, 720 by default). */
const drawn = ({ path, width = 720 }: Args) => (
  <div style={{ width }}>
    <FrameTabs path={path}>
      <p data-page className="px-4 py-6 text-body-medium">
        The page at {path}.
      </p>
    </FrameTabs>
  </div>
);

/**
 * The frame's strips of tabs, Settings' and the Library's, the kit's primary `Tabs`, `TabList`, `Tab` and `TabPanel`, a story a
 * state: Settings selected, another tab selected, the Library's strip, and a page with one view, drawn bare.
 */
const meta: Meta<Args> = { title: 'Frame/FrameTabs', args: { path: '/settings' }, render: drawn };
export default meta;

type Story = StoryObj<Args>;

/** On Settings: the five tabs, Settings selected, each a link to its own address, and its page in the panel. */
export const OnSettings: Story = {
  play: async ({ canvasElement }) => {
    const strip = within(canvasElement).getByRole('tablist', { name: 'Settings' });
    const tabs = within(strip).getAllByRole('tab');
    await expect(tabs.map((tab) => tab.textContent)).toEqual(['Server', 'Setup', 'Tokens', 'Roles', 'Audit log']);
    await expect(tabs.map((tab) => tab.getAttribute('href'))).toEqual(['/settings', '/setup', '/tokens', '/roles', '/audit']);
    await expect(within(strip).getByRole('tab', { selected: true })).toHaveTextContent('Server');
    await expect(within(canvasElement).getByRole('tabpanel')).toHaveTextContent('The page at /settings.');
  },
};

/** On Tokens: its tab alone selected. */
export const OnTokens: Story = {
  args: { path: '/tokens' },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole('tab', { selected: true })).toHaveTextContent('Tokens');
  },
};

/** On the Library's Agents and skills page: the strip named Library, its four tabs, Agents and skills alone selected. */
export const OnAgents: Story = {
  args: { path: '/agents' },
  play: async ({ canvasElement }) => {
    const strip = within(canvasElement).getByRole('tablist', { name: 'Library' });
    const tabs = within(strip).getAllByRole('tab');
    await expect(tabs.map((tab) => tab.textContent)).toEqual(['Library', 'Agents and skills', 'Workflows', 'Catalogs']);
    await expect(tabs.map((tab) => tab.getAttribute('href'))).toEqual(['/library', '/agents', '/workflows', '/catalogs']);
    await expect(within(strip).getByRole('tab', { selected: true })).toHaveTextContent('Agents and skills');
    await expect(within(canvasElement).getByRole('tabpanel')).toHaveTextContent('The page at /agents.');
  },
};

/** A page with one view: no strip, the page bare. */
export const OnePage: Story = {
  args: { path: '/stats' },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).queryByRole('tablist')).toBeNull();
    await expect(within(canvasElement).getByText('The page at /stats.')).toBeVisible();
  },
};

/** Reads the strip in a column: it stays inside the column, scrolls what does not fit, and no tab is cut off its own label. */
async function stripHolds(canvasElement: HTMLElement) {
  const list = within(canvasElement).getByRole('tablist', { name: 'Library' });
  const column = canvasElement.firstElementChild!.getBoundingClientRect();
  let scroller: HTMLElement | null = list;
  while (scroller !== null && !/auto|scroll/.test(getComputedStyle(scroller).overflowX)) scroller = scroller.parentElement;
  if (scroller === null) await expect(list.scrollWidth).toBeLessThanOrEqual(list.clientWidth + 1);
  else await expect(scroller.getBoundingClientRect().right).toBeLessThanOrEqual(column.right + 1);
  await expect(list.getBoundingClientRect().left).toBeGreaterThanOrEqual(column.left - 1);
  for (const tab of within(list).getAllByRole('tab')) await expect(tab.scrollWidth).toBeLessThanOrEqual(tab.clientWidth + 1);
}

/** In a 640 px column the Library's strip holds its four tabs, scrolling what does not fit. */
export const At640: Story = {
  args: { path: '/agents', width: 640 },
  play: async ({ canvasElement }) => stripHolds(canvasElement),
};

/** The same in a 360 px column, a phone's. */
export const At360: Story = {
  args: { path: '/agents', width: 360 },
  play: async ({ canvasElement }) => stripHolds(canvasElement),
};
