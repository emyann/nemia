import { expect, waitFor } from 'storybook/test';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { noSideways, viewOf, shaped } from '../../../../.storybook/appliedTab';
import { appliedSeeded, millFactory } from '../../../../.storybook/fixtures/applied';
import { TemplateFileView } from './TemplateFileView';

/** The part as the Template tab draws it, one story a state, wide and at 360 pixels. Nothing moves. */
const meta: Meta<typeof TemplateFileView> = {
  title: 'Factory/TemplateFileView',
  component: TemplateFileView,
  parameters: { layout: 'fullscreen' },
};
export default meta;

type Story = StoryObj<typeof meta>;

/** A markdown file, through the board's file view: the keys its frontmatter sets, then its body. */
export const FileMarkdown: Story = {
  render: () => shaped(appliedSeeded(millFactory(), {}), 1100, 'file:agents/smith.md'),
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector('[data-file-view]')?.textContent).toContain('Caster'));
    await expect(canvasElement.querySelector('[data-template-view="file"] strong')?.textContent).toBe('check');
  },
};

/** The same at 360 pixels. */
export const FileNarrow: Story = {
  render: () => shaped(appliedSeeded(millFactory(), {}), 360, 'file:agents/smith.md'),
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(viewOf(canvasElement)).toBe('file'));
    await noSideways();
  },
};

/** A file that is not text: its size, no body. */
export const FileNotText: Story = {
  render: () => shaped(appliedSeeded(millFactory(), {}), 1100, 'file:tools/die.bin'),
  play: async ({ canvasElement }) => {
    await waitFor(() =>
      expect(canvasElement.querySelector('[data-template-view="file"]')?.textContent).toContain('This file is not text: 4 bytes.'),
    );
  },
};
