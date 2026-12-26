import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { fits, lineOver, stepAt, viewDrawn, WholePage, type PageArgs } from '../../../.storybook/stepWhole';

/** The page of a node that decides or waits, with no session: its route or its conditions on its one Out chip, and its side section. */
const meta: Meta<PageArgs> = {
  title: 'Run/StepPageNode',
  args: { place: 'routed', width: 1152, viewer: 'owner' },
  render: (args) => <WholePage {...args} />,
};
export default meta;

type Story = StoryObj<typeof meta>;

/** Its one Out chip, shown with none asked for: `name`, drawing `rows` rows under a line that says `words`. */
const opensOn =
  (name: string, row: string, rows: number, words: string) =>
  async ({ canvasElement }: { canvasElement: HTMLElement }) => {
    const chips = canvasElement.querySelectorAll('[data-plate-side="out"] [data-chip]');
    await expect([...chips].map((chip) => chip.getAttribute('data-chip'))).toEqual([`out:+${name}`]);
    await expect(viewDrawn(canvasElement)).toBe(`out:+${name}`);
    await expect(canvasElement.querySelectorAll(row)).toHaveLength(rows);
    await expect(lineOver(canvasElement)).toBe(`${name}${words}`);
    await fits(canvasElement);
  };

/** A condition that took a route: what it started, what it skipped, and no session. */
export const RouteTaken: Story = {
  args: { place: 'routed' },
  parameters: { at: stepAt('choose') },
  play: opensOn('route', '[data-route-row]', 4, 'answered by its table'),
};

/** The same in a phone's column. */
export const RouteTakenNarrow: Story = { ...RouteTaken, args: { place: 'routed', width: 360 } };

/** A route a person gave: the line says whose it is, since the rows read as any route taken. */
export const RouteByHand: Story = {
  args: { place: 'routedByHand' },
  parameters: { at: stepAt('choose') },
  play: opensOn('route', '[data-route-row][data-result="taken"]', 2, 'answered by a person'),
};

/** A route its judge proposes, at the gate. */
export const RouteProposed: Story = {
  args: { place: 'proposed' },
  parameters: { at: stepAt('choose') },
  play: opensOn('route', '[data-route-row][data-result="proposed"]', 2, 'proposed by its judge'),
};

/** A condition passed by as everything before it was: it will take no route, so nothing it may start is open. */
export const RoutePassedBy: Story = {
  args: { place: 'passedBy' },
  parameters: { at: stepAt('choose') },
  play: opensOn('route', '[data-route-row][data-result="skipped"]', 4, 'passed by'),
};

/** A wait whose conditions are all met. */
export const WaitMet: Story = {
  args: { place: 'waited' },
  parameters: { at: stepAt('land') },
  play: opensOn('conditions', '[data-condition-row]', 4, '4 of 4 met'),
};

/** The same in a phone's column. */
export const WaitMetNarrow: Story = { ...WaitMet, args: { place: 'waited', width: 360 } };
