import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { fits, stepAt, viewDrawn, WholePage, type PageArgs } from '../../../.storybook/stepWhole';

/** The page of a node that decides or waits, with no session: its route or its conditions on its one Out chip, and its side section. */
const meta: Meta<PageArgs> = {
  title: 'Run/StepPageNode',
  args: { place: 'routed', width: 1152, viewer: 'owner' },
  render: (args) => <WholePage {...args} />,
};
export default meta;

type Story = StoryObj<typeof meta>;

/** Its one Out chip, shown with none asked for: `name`, drawing `rows` rows. */
const opensOn =
  (name: string, row: string, rows: number) =>
  async ({ canvasElement }: { canvasElement: HTMLElement }) => {
    const chips = canvasElement.querySelectorAll('[data-plate-side="out"] [data-chip]');
    await expect([...chips].map((chip) => chip.getAttribute('data-chip'))).toEqual([`out:+${name}`]);
    await expect(viewDrawn(canvasElement)).toBe(`out:+${name}`);
    await expect(canvasElement.querySelectorAll(row)).toHaveLength(rows);
    await fits(canvasElement);
  };

/** A condition that took a route: what it started, what it skipped, and no session. */
export const RouteTaken: Story = {
  args: { place: 'routed' },
  parameters: { at: stepAt('choose') },
  play: opensOn('route', '[data-route-row]', 4),
};

/** The same in a phone's column. */
export const RouteTakenNarrow: Story = { ...RouteTaken, args: { place: 'routed', width: 360 } };

/** A wait whose conditions are all met. */
export const WaitMet: Story = {
  args: { place: 'waited' },
  parameters: { at: stepAt('land') },
  play: opensOn('conditions', '[data-condition-row]', 4),
};

/** The same in a phone's column. */
export const WaitMetNarrow: Story = { ...WaitMet, args: { place: 'waited', width: 360 } };
