import { expect, waitFor } from 'storybook/test';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { type Width, shaped } from '../../../../.storybook/appliedTab';
import { appliedSeeded, millFactory } from '../../../../.storybook/fixtures/applied';

/** The part as the Template tab draws it, one story a state, wide and at 360 pixels. Nothing moves. */
const meta: Meta<Width> = {
  title: 'Factory/TemplateBranchView',
  parameters: { layout: 'fullscreen' },
};
export default meta;

type Story = StoryObj<typeof meta>;

/** A branch the template brings nothing in: dimmed in the tree, and it says so. */
export const BranchEmpty: Story = {
  args: { width: 1100 },
  render: ({ width }) => shaped(appliedSeeded(millFactory(), {}), width, 'mcp'),
  play: async ({ canvasElement }) => {
    await waitFor(() =>
      expect(canvasElement.querySelector('[data-template-view="mcp"]')?.textContent).toContain('This template brings none.'),
    );
  },
};

/** A branch with its rows, a leaf picked: its row marked. */
export const BranchLeaf: Story = {
  args: { width: 1100 },
  render: ({ width }) => shaped(appliedSeeded(millFactory(), {}), width, 'program:watch'),
  play: async ({ canvasElement }) => {
    await waitFor(() =>
      expect(canvasElement.querySelector('[data-branch-row="program:watch"]')?.getAttribute('aria-current')).toBe('true'),
    );
  },
};

/** The rules, through the same view. */
export const Rules: Story = {
  args: { width: 1100 },
  render: ({ width }) => shaped(appliedSeeded(millFactory(), {}), width, 'rules'),
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector('[data-file-view]')?.textContent).toContain('Never pour on a Friday'));
  },
};
