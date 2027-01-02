import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { Plus, ShieldPlus, UserPlus } from 'lucide-react';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { Body, Button, FabMenu } from 'ui/ds';
import { atRest, grown } from 'ui/stories/play';
import { CutGrow } from './CutGrow';
import { FloatingAction, FloatingColumn } from './FloatingAction';

/**
 * A page's one floating action over its scrolling column: on a page shorter than the column, on a longer one, grown, and narrow; and a
 * menu of two.
 */
const meta: Meta<typeof FloatingAction> = { title: 'Look/FloatingAction', component: FloatingAction, args: { children: null } };
export default meta;

type Story = StoryObj<typeof FloatingAction>;

/** The action that grows into a surface where it stands. */
function Grows() {
  const [isOpen, setOpen] = useState(false);
  return (
    <CutGrow
      press={
        <Button variant="fab" icon={Plus}>
          Add a line
        </Button>
      }
      title="Add a line"
      placement="top end"
      isOpen={isOpen}
      onOpenChange={setOpen}
    >
      <Body size="medium" component="p">
        It goes under the last one.
      </Body>
    </CutGrow>
  );
}

/** Two actions, in a menu. */
const MENU = (
  <FabMenu
    aria-label="Add"
    icon={Plus}
    items={[
      { id: 'person', label: 'Add a person', icon: UserPlus },
      { id: 'rule', label: 'Add a rule', icon: ShieldPlus },
    ]}
  />
);

/** A page of `lines` lines in a scrolling column of the story's own, with its floating `action`. */
const column =
  (width: number, lines: number, action = <Grows />) =>
  () =>
    (
      // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- a box that scrolls is reached by the keyboard
      <div data-column tabIndex={0} className="flex flex-col overflow-y-auto border border-outline-variant" style={{ width, height: 480 }}>
        <FloatingColumn>
          <div className="flex-1 p-4">
            {Array.from({ length: lines }, (_, at) => (
              <Body key={at} size="medium" component="p" data-line className="py-3">
                Line {at + 1}
              </Body>
            ))}
            <FloatingAction>{action}</FloatingAction>
          </div>
        </FloatingColumn>
      </div>
    );

/** How far the action stands from the column's right and bottom edges, its hairline left out. */
const standsOff = (canvasElement: HTMLElement) => {
  const box = canvasElement.querySelector('[data-column]')!;
  const { left, top } = box.getBoundingClientRect();
  const fab = within(canvasElement).getByRole('button').getBoundingClientRect();
  return [left + box.clientLeft + box.clientWidth - fab.right, top + box.clientTop + box.clientHeight - fab.bottom].map(Math.round);
};

/** On a page shorter than its column: at the column's foot, 16 pixels from its right and bottom edges. */
export const AtRest: Story = {
  render: column(640, 2),
  play: ({ canvasElement }) => expect(standsOff(canvasElement)).toEqual([16, 16]),
};

/** On a longer page it keeps its place as the page scrolls, and at the end of the page its last line stands clear above it. */
export const Scrolled: Story = {
  render: column(640, 20),
  play: async ({ canvasElement }) => {
    await expect(standsOff(canvasElement)).toEqual([16, 16]);
    const box = canvasElement.querySelector('[data-column]')!;
    box.scrollTop = box.scrollHeight;
    await expect(standsOff(canvasElement)).toEqual([16, 16]);
    const last = [...canvasElement.querySelectorAll('[data-line]')].at(-1)!.getBoundingClientRect();
    await expect(last.bottom).toBeLessThanOrEqual(within(canvasElement).getByRole('button').getBoundingClientRect().top);
  },
};

/** Pressed: the surface stands over the action, its foot and its end edge the action's own. */
export const Grown: Story = {
  tags: ['overlay'],
  render: column(640, 2),
  play: async ({ canvasElement }) => {
    const fab = within(canvasElement).getByRole('button');
    const { right, bottom } = fab.getBoundingClientRect();
    await userEvent.click(fab);
    const plate = (await grown('Add a line')).closest('[data-slot="grow-surface"]')!.getBoundingClientRect();
    await expect([plate.right, plate.bottom].map(Math.round)).toEqual([right, bottom].map(Math.round));
  },
};

/** In a 360 px column. */
export const Narrow: Story = {
  render: column(360, 2),
  play: ({ canvasElement }) => expect(standsOff(canvasElement)).toEqual([16, 16]),
};

/** Two actions, closed: the button is its icon alone, its name said to a screen reader. */
export const Menu: Story = {
  render: column(640, 2, MENU),
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.getByRole('button', { name: 'Add' })).toHaveAttribute('aria-expanded', 'false');
    await expect(standsOff(canvasElement)).toEqual([16, 16]);
  },
};

/** Closed in a 360 px column. */
export const MenuNarrow: Story = { ...Menu, render: column(360, 2, MENU) };

/** Opens the menu: its items stand over the button, their end edges on one line, 16 pixels short of the button's middle. */
const opens: Story['play'] = async ({ canvas }) => {
  const button = canvas.getByRole('button', { name: 'Add' });
  await userEvent.click(button);
  const items = await canvas.findAllByRole('button', { name: /^Add a/ });
  atRest();
  const { left, width } = button.getBoundingClientRect();
  const short = () => items.map((one) => Math.round(left + width / 2 - one.getBoundingClientRect().right));
  await waitFor(() => expect(short()).toEqual([16, 16]));
};

/** The menu open: each item a numbered plate wired to the button, and the button, in ink, the way to close it. */
export const MenuOpen: Story = { render: column(640, 2, MENU), play: opens };

/** The menu open in a 360 px column. */
export const MenuOpenNarrow: Story = { render: column(360, 2, MENU), play: opens };
