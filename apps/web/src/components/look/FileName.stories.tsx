import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { settled } from '../../../.storybook/play';
import { Body, Chip } from '@/components/ui/ds';
import { FileLabel, FileName } from './FileName';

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
    await expect(name.firstElementChild).toHaveTextContent(/^1-files-tab-intake-read\.png$/);
    const head = name.children[1];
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

/** On a chip in a narrow place, with its size: the ending and the size stand whole, and the link is called by the whole name, once. */
export const OnAChip: Story = {
  args: { name: 'the-files-of-a-step-dark.png' },
  render: ({ name }) => (
    <div style={{ width: 200 }}>
      <Chip href="#file" className="max-w-full" classNames={{ label: 'min-w-0' }}>
        <FileLabel name={name} size="48 KB" />
      </Chip>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const chip = within(canvasElement).getByRole('link', { name: 'the-files-of-a-step-dark.png · 48 KB' });
    await expect(chip.getBoundingClientRect().width).toBeLessThanOrEqual(200);
    await expect(within(chip).getByText('· 48 KB').getBoundingClientRect().right).toBeLessThanOrEqual(chip.getBoundingClientRect().right);
    await settled(canvasElement);
  },
};

/** A path whose folder has a dot in its name: that dot starts no extension, so the head still gives way and nothing leaves the box. */
export const APath: Story = {
  args: { name: 'packages/web/v1.2/generated/fixtures/Makefile' },
  play: async ({ canvasElement }) => {
    const name = canvasElement.querySelector<HTMLElement>('[data-file-name]')!;
    await expect(name.lastElementChild).toHaveTextContent('kefile');
    await expect(name.lastElementChild!.getBoundingClientRect().right).toBeLessThanOrEqual(
      name.parentElement!.getBoundingClientRect().right,
    );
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
