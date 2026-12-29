import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { Tab, TabPanel, Tabs } from 'ui/ds';
import { StripTabList } from './StripTabList';

/** The strip's tabs, in their order. */
const NAMES = ['Overview', 'Agent', 'Skills', 'Servers', 'Tools', 'File'];

/**
 * The board's strip of tabs, on `SideEnds` (`ui/parts`): where the tabs do not fit, an arrow at each end of their own line, the one that
 * leads nowhere dimmed, and the open tab always in view.
 */
const meta: Meta<{ width: number; open: string }> = {
  title: 'Look/StripTabList',
  args: { width: 360, open: 'Overview' },
  render: ({ width, open }) => (
    <div data-column style={{ width }}>
      <Tabs defaultSelectedKey={open} keyboardActivation="manual">
        <StripTabList label="Step">
          {NAMES.map((name) => (
            <Tab key={name} id={name}>
              {name}
            </Tab>
          ))}
        </StripTabList>
        {NAMES.map((name) => (
          <TabPanel key={name} id={name}>
            {name}
          </TabPanel>
        ))}
      </Tabs>
    </div>
  ),
};
export default meta;
type Story = StoryObj<typeof meta>;

/**
 * The strip of the story: its column, its line, its list, the open tab and its two arrows, null where none is drawn.
 * @param root The story's root.
 */
const partsOf = (root: HTMLElement) => ({
  column: root.querySelector<HTMLElement>('[data-column]')!,
  line: root.querySelector<HTMLElement>('[data-side-ends]')!,
  list: within(root).getByRole('tablist'),
  open: within(root).getByRole('tab', { selected: true }),
  left: within(root).queryByRole('button', { name: 'Scroll left' }),
  right: within(root).queryByRole('button', { name: 'Scroll right' }),
});

/** Whether `inner` stands whole between the left and right edges of `outer`, to the rounding. */
const inside = (inner: Element, outer: Element) => {
  const [a, b] = [inner.getBoundingClientRect(), outer.getBoundingClientRect()];
  return a.left >= b.left - 1 && a.right <= b.right + 1;
};

/** That an arrow is drawn, and dimmed or not. */
const dims = (root: HTMLElement, way: 'left' | 'right', dimmed: boolean) =>
  waitFor(() => expect(partsOf(root)[way]?.getAttribute('aria-disabled')).toBe(String(dimmed)));

/** At its start in a phone's column: both arrows on the tabs' own line, inside the column, the left one dimmed. */
export const AtStart: Story = {
  play: async ({ canvasElement }) => {
    await dims(canvasElement, 'left', true);
    await dims(canvasElement, 'right', false);
    const { column, line, list, left, right } = partsOf(canvasElement);
    await expect(line.getBoundingClientRect().height, 'no taller than the tabs').toBe(48);
    await expect(list.getBoundingClientRect().height).toBe(48);
    await expect([inside(left!, column), inside(right!, column)]).toEqual([true, true]);
    await expect(column.scrollWidth).toBeLessThanOrEqual(column.clientWidth);
  },
};

/** Everything shown: no arrow, and the tabs have the whole line. */
export const AllShown: Story = {
  args: { width: 720 },
  play: async ({ canvasElement }) => {
    const { line, list, left, right } = partsOf(canvasElement);
    await expect([left, right]).toEqual([null, null]);
    await expect(list.clientWidth).toBe(line.clientWidth);
  },
};

/** A column that cuts the last tab's word has arrows; one that hides only the empty room after it has none. */
export const HidesOnlyRoom: Story = {
  play: async ({ canvasElement }) => {
    const { column } = partsOf(canvasElement);
    const tabs = within(canvasElement).getAllByRole('tab');
    const whole = Math.round(tabs.reduce((sum, tab) => sum + tab.getBoundingClientRect().width, 0));
    column.style.width = `${whole - 24}px`;
    await dims(canvasElement, 'right', false);
    column.style.width = `${whole - 8}px`;
    await waitFor(() => expect(partsOf(canvasElement).right).toBeNull());
    await expect(partsOf(canvasElement).list.clientWidth).toBe(whole - 8);
  },
};

/** Opened on its last tab: that tab whole in view, the right arrow dimmed, and the page where it was. */
export const LastOpen: Story = {
  args: { open: 'File' },
  play: async ({ canvasElement }) => {
    await dims(canvasElement, 'right', true);
    await dims(canvasElement, 'left', false);
    const { list, open } = partsOf(canvasElement);
    await expect(open).toHaveTextContent('File');
    await expect(inside(open, list), 'the open tab is whole in the list').toBe(true);
    await expect([scrollX, scrollY]).toEqual([0, 0]);
  },
};

/** Pressed to its end: each press brings the first cut tab whole, opens none, and the arrow dims there and keeps the focus. */
export const PressToNext: Story = {
  play: async ({ canvasElement }) => {
    await dims(canvasElement, 'right', false);
    const { list, right } = partsOf(canvasElement);
    const next = within(list)
      .getAllByRole('tab')
      .find((tab) => !inside(tab, list))!;
    await userEvent.click(right!);
    await waitFor(() => expect(inside(next, list), 'the first cut tab is whole').toBe(true));
    await userEvent.click(right!);
    await dims(canvasElement, 'right', true);
    await expect(right).toHaveFocus();
    await expect(partsOf(canvasElement).open).toHaveTextContent('Overview');
  },
};

/** Scrolled to its middle: what a finger meets just inside the tabs' edges is the tabs, never an arrow. */
export const Targets: Story = {
  play: async ({ canvasElement }) => {
    await dims(canvasElement, 'right', false);
    const { list } = partsOf(canvasElement);
    list.scrollLeft = 40;
    await dims(canvasElement, 'left', false);
    const { left, right, top, bottom } = list.getBoundingClientRect();
    for (const x of [left + 1, right - 1])
      for (const y of [top + 4, (top + bottom) / 2, bottom - 4]) await expect(list.contains(document.elementFromPoint(x, y))).toBe(true);
  },
};
