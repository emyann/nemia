import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { settled } from '../../../.storybook/play';
import { Body } from '@/components/ui/ds';
import { FileName } from './FileName';

/**
 * A file's name, cut in its middle where there is too little room for it: its extension and the six characters before it stay whole,
 * and the full name is on hover.
 */
const meta: Meta<typeof FileName> = {
  title: 'Look/FileName',
  component: FileName,
  render: (args) => (
    <Body size="medium" component="div" className="font-mono" style={{ width: 160 }}>
      <FileName {...args} />
    </Body>
  ),
};
export default meta;
type Story = StoryObj<typeof meta>;

/** A name that fits is drawn whole. */
export const Short: Story = {
  args: { name: 'notes.md' },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-file-name]')).toHaveTextContent('notes.md');
    await settled(canvasElement);
  },
};

/** A long name loses its head, with an ellipsis, and keeps `e-read.png` whole. */
export const Cut: Story = {
  args: { name: '1-files-tab-intake-read.png' },
  play: async ({ canvasElement }) => {
    const name = canvasElement.querySelector<HTMLElement>('[data-file-name]')!;
    await expect(name).toHaveAttribute('title', '1-files-tab-intake-read.png');
    const head = name.firstElementChild!;
    await expect(head.scrollWidth).toBeGreaterThan(head.clientWidth);
    const tail = name.lastElementChild as HTMLElement;
    await expect(tail).toHaveTextContent('e-read.png');
    await expect(tail).toBeVisible();
    await settled(canvasElement);
  },
};

/** A long name with no extension keeps its last six characters. */
export const NoExtension: Story = {
  args: { name: 'a-very-long-file-name-with-no-extension' },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-file-name]')?.lastElementChild).toHaveTextContent('ension');
    await settled(canvasElement);
  },
};

/** A dot file has no extension: the dot is part of its name. */
export const DotFile: Story = {
  args: { name: '.env' },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-file-name]')).toHaveTextContent('.env');
    await settled(canvasElement);
  },
};
