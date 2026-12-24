import type { Meta, StoryObj } from '@storybook/react-vite';
import { Plus } from 'lucide-react';
import { expect, userEvent, within } from 'storybook/test';
import { Body, Button, GrowSurface, GrowTrigger } from '@/components/ui/ds';
import { grown } from '../../../.storybook/play';
import { FloatingAction, FloatingColumn } from './FloatingAction';

/** A page's one floating action over its scrolling column: on a page shorter than the column, on a longer one, grown, and narrow. */
const meta: Meta<typeof FloatingAction> = { title: 'Look/FloatingAction', component: FloatingAction, args: { children: null } };
export default meta;

type Story = StoryObj<typeof FloatingAction>;

/** A page of `lines` lines in a scrolling column of the story's own, with its floating action, which grows. */
const column = (width: number, lines: number) => () =>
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
          <FloatingAction>
            <GrowTrigger>
              <Button variant="fab" icon={Plus}>
                Add a line
              </Button>
              <GrowSurface title="Add a line" placement="top end" className="w-80">
                <div className="flex justify-end">
                  <Button variant="outlined" slot="close">
                    Cancel
                  </Button>
                </div>
              </GrowSurface>
            </GrowTrigger>
          </FloatingAction>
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

/** Pressed: the plate stands over the action, its foot and its end edge the action's own. */
export const Grown: Story = {
  tags: ['overlay'],
  render: column(640, 2),
  play: async ({ canvasElement }) => {
    const fab = within(canvasElement).getByRole('button');
    const { right, bottom } = fab.getBoundingClientRect();
    await userEvent.click(fab);
    const plate = (await grown('Add a line')).getBoundingClientRect();
    await expect([plate.right, plate.bottom].map(Math.round)).toEqual([right, bottom].map(Math.round));
  },
};

/** In a 360 px column. */
export const Narrow: Story = {
  render: column(360, 2),
  play: ({ canvasElement }) => expect(standsOff(canvasElement)).toEqual([16, 16]),
};
