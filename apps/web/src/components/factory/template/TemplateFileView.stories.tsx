import { expect, waitFor } from 'storybook/test';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { type Width, noSideways, viewOf, shaped } from '../../../../.storybook/appliedTab';
import { appliedSeeded, millFactory } from '../../../../.storybook/fixtures/applied';

/** The part as the Template tab draws it, one story a state, wide and at 360 pixels. Nothing moves. */
const meta: Meta<Width> = {
  title: 'Factory/TemplateFileView',
  parameters: { layout: 'fullscreen' },
};
export default meta;

type Story = StoryObj<typeof meta>;

/** A markdown file, through the board's file view: the keys its frontmatter sets, then its body. */
export const FileMarkdown: Story = {
  args: { width: 1100 },
  render: ({ width }) => shaped(appliedSeeded(millFactory(), {}), width, 'file:agents/smith.md'),
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector('[data-file-view]')?.textContent).toContain('Caster'));
    await expect(canvasElement.querySelector('[data-template-view="file"] strong')?.textContent).toBe('check');
  },
};

/** The same at 360 pixels. */
export const FileNarrow: Story = {
  args: { width: 360 },
  render: ({ width }) => shaped(appliedSeeded(millFactory(), {}), width, 'file:agents/smith.md'),
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(viewOf(canvasElement)).toBe('file'));
    await noSideways();
  },
};

/** A file that is not text: its size, no body. */
export const FileNotText: Story = {
  args: { width: 1100 },
  render: ({ width }) => shaped(appliedSeeded(millFactory(), {}), width, 'file:tools/die.bin'),
  play: async ({ canvasElement }) => {
    await waitFor(() =>
      expect(canvasElement.querySelector('[data-template-view="file"]')?.textContent).toContain('This file is not text: 4 bytes.'),
    );
  },
};
