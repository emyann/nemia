import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor, within } from 'storybook/test';
import { settled } from 'ui/stories/play';
import { chipNamed, fits, Panel, panelAt, panelFits, stepAt, viewDrawn, WholePage, type PageArgs } from '../../../../.storybook/stepWhole';

/** Who asked for each field of a step's closeout: its agent's fields, then its own, each group naming its schema file. */
const meta: Meta<PageArgs> = {
  title: 'Run/StepFields',
  args: { place: 'fields', width: 1152, viewer: 'owner' },
  parameters: { at: `${stepAt('design')}?chip=fields` },
  render: (args) => <WholePage {...args} />,
};
export default meta;

type Story = StoryObj<typeof meta>;

/** The group of the fields the step's agent, or the step, asked for. */
const askedBy = (canvas: HTMLElement, by: 'agent' | 'step') => within(canvas.querySelector<HTMLElement>(`[data-asked-by="${by}"]`)!);

/** Opened by its link beside the full report: each group links to its file, and a field's name shows the chip that draws it. */
export const Wide: Story = {
  parameters: { at: stepAt('design') },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole('link', { name: 'Its fields' }));
    await waitFor(() => expect(viewDrawn(canvasElement)).toBe('fields'));
    const groups = [...canvasElement.querySelectorAll('[data-asked-by]')].map((group) => group.getAttribute('data-asked-by'));
    await expect(groups, "the agent's first").toEqual(['agent', 'step']);
    const [agent, step] = [askedBy(canvasElement, 'agent'), askedBy(canvasElement, 'step')];
    const files = [agent.getByRole('link', { name: 'planner.schema.json' }), step.getByRole('link', { name: 'design.schema.json' })];
    await expect(files.map((link) => Object.fromEntries(new URL(link.getAttribute('href')!, 'http://board').searchParams))).toEqual([
      { tab: 'files', file: 'planner.schema.json', agent: 'planner' },
      { tab: 'files', file: 'design.schema.json' },
    ]);
    await expect(agent.getByText('open')).toBeVisible();
    await expect(agent.queryByRole('link', { name: 'open' }), 'a field not given leads nowhere').toBeNull();
    await userEvent.click(agent.getByRole('link', { name: 'changes' }));
    await waitFor(() => expect(chipNamed(canvasElement)).toBe('out:field:changes'));
    await userEvent.click(canvas.getByRole('link', { name: 'Its fields' }));
    await waitFor(() => expect(viewDrawn(canvasElement)).toBe('fields'));
    await settled(canvasElement);
    await fits(canvasElement);
  },
};

/** In a phone's column: what a field holds stands under its name. */
export const Narrow: Story = {
  args: { width: 360 },
  play: async ({ canvasElement }) => {
    const row = canvasElement.querySelector('[data-asked-field="spec"]')!;
    const [name, held] = [row.querySelector('dt')!, row.querySelector('dd')!].map((cell) => cell.getBoundingClientRect());
    await expect(held.top).toBeGreaterThanOrEqual(name.bottom);
    await fits(canvasElement);
  },
};

/**
 * A run whose workflow the board has no page of: the schema file is named, with no link. Nor is an empty field a link, though it is the
 * thing the step makes, which a link asks its first chip for.
 */
export const NoPage: Story = {
  args: { place: 'fieldsNoPage' },
  parameters: { at: `${stepAt('review')}?chip=fields` },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.getByText('reviewer.schema.json')).toBeVisible();
    await expect(canvas.queryByRole('link', { name: 'reviewer.schema.json' })).toBeNull();
    const agent = askedBy(canvasElement, 'agent');
    await expect(agent.getByRole('link', { name: 'read' })).toBeVisible();
    await expect(agent.queryByRole('link', { name: 'findings' }), 'no chip draws an empty field').toBeNull();
    await fits(canvasElement);
  },
};

/** In the panel beside a run, where a press shows a view and writes no address. */
export const InPanel: Story = {
  args: { width: 400 },
  parameters: { at: panelAt('design') },
  render: (args) => <Panel {...args} height={1500} />,
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Its fields' }));
    await waitFor(() => expect(viewDrawn(canvasElement)).toBe('fields'));
    await userEvent.click(askedBy(canvasElement, 'step').getByRole('button', { name: 'handsOver' }));
    await waitFor(() => expect(viewDrawn(canvasElement)).toBe('out:root'));
    await userEvent.click(canvas.getByRole('button', { name: 'Its fields' }));
    await waitFor(() => expect(viewDrawn(canvasElement)).toBe('fields'));
    await settled(canvasElement);
    await panelFits(canvasElement);
  },
};
