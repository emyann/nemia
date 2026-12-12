import { expect, waitFor, within } from 'storybook/test';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { noSideways, shaped, standing, viewOf } from '../../../../.storybook/appliedTab';
import { atRest } from '../../../../.storybook/play';
import { appliedSeeded, millFactory } from '../../../../.storybook/fixtures/applied';
import { TemplateTab } from './TemplateTab';

/**
 * A factory's Template tab: the tree beside the inspector of the node picked, wide and at 360 pixels. The only motion is the kit tree's
 * chevron turning as a branch opens; nothing else moves. Each inspector view has its own stories beside it.
 */
const meta: Meta<typeof TemplateTab> = {
  title: 'Factory/TemplateTab',
  component: TemplateTab,
  parameters: { layout: 'fullscreen' },
};
export default meta;

type Story = StoryObj<typeof meta>;

/** The template itself: its description, counts, what is the factory's own, and its upgrade state; a press on a node picks it. */
export const Root: Story = {
  render: () => shaped(appliedSeeded(millFactory(), {}), 1100),
  play: async ({ canvasElement, userEvent }) => {
    await within(canvasElement).findByRole('treegrid', { name: 'What the template brings' });
    await expect(viewOf(canvasElement)).toBe('template');
    await expect(canvasElement.querySelector('[data-template-yours]')?.textContent ?? 'missing').toContain('2 settings changed');
    await expect(canvasElement.querySelector('[data-yours-hire="ship/load"]')?.textContent ?? 'missing').toContain('smith');
    await expect(canvasElement.querySelector('[data-template-node="mcp"]')?.hasAttribute('data-empty'), 'an empty branch is dimmed').toBe(
      true,
    );
    await expect(canvasElement.querySelector('[data-template-count]'), 'no count on the tab').not.toBeNull();
    await userEvent.click(canvasElement.querySelector('[data-template-node="agents"]') as HTMLElement);
    await waitFor(() => expect(standing(canvasElement)).toContain('node=agents'));
    await noSideways();
    atRest();
  },
};

/** The same at 360 pixels: the tree above the inspector, the counts wrapping. */
export const RootNarrow: Story = {
  render: () => shaped(appliedSeeded(millFactory(), {}), 360),
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByRole('treegrid', { name: 'What the template brings' });
    const tree = canvasElement.querySelector('[data-template-tree]')?.getBoundingClientRect();
    const view = canvasElement.querySelector('[data-template-inspector]')?.getBoundingClientRect();
    await expect(tree !== undefined && view !== undefined && tree.bottom <= view.top + 1, 'the tree sits above the inspector').toBe(true);
    await noSideways();
  },
};
