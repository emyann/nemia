import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor } from 'storybook/test';
import { Body } from '../ds/index.ts';
import { atRest, settled } from '../../stories/play.ts';
import { CopyPress } from './CopyPress.tsx';
import { FileName } from './FileName.tsx';
import { COPY_REST_MS } from './useCopy.ts';

/** The one copy control: an icon press that copies a text, and says so for a moment, on the page and to a screen reader. */
const meta: Meta<typeof CopyPress> = {
  title: 'Look/CopyPress',
  component: CopyPress,
  args: { text: 'shop open the-corner', of: 'command' },
};
export default meta;

type Story = StoryObj<typeof CopyPress>;

/**
 * While the story is drawn, a page whose clipboard and selection copy both take a text, or both refuse it, and whose copied moment is
 * held past the time it lasts. Returns what puts the page back.
 */
const heldCopy = (takes: boolean) => () => {
  const later = window.setTimeout.bind(window);
  const writeText = async (text: string) => {
    if (!takes) throw new Error('NotAllowedError');
    document.body.dataset.written = text;
  };
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  Object.defineProperty(document, 'execCommand', { value: () => takes, configurable: true });
  window.setTimeout = ((run: () => void, ms?: number) => (ms === COPY_REST_MS ? 0 : later(run, ms))) as typeof window.setTimeout;
  return () => {
    window.setTimeout = later;
    Reflect.deleteProperty(navigator, 'clipboard');
    Reflect.deleteProperty(document, 'execCommand');
    delete document.body.dataset.written;
  };
};

/** At rest: it offers to copy, and its status region is there and silent, so what it says next is heard. */
export const Resting: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('button')).toHaveAccessibleName('Copy the command shop open the-corner');
    await expect(canvas.getByRole('status')).toBeEmptyDOMElement();
  },
};

/** Just copied: a check in place of its glyph, and "Copied" to a screen reader, held here past the moment it lasts. */
export const Copied: Story = {
  beforeEach: heldCopy(true),
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole('button'));
    await waitFor(() => expect(canvas.getByRole('status')).toHaveTextContent('Copied'));
    await expect(canvas.getByTitle('Copied')).toBeVisible();
    await settled(canvasElement);
  },
};

/** Neither the clipboard nor the selection took it: its glyph stays, and it says so the same way. */
export const Failed: Story = {
  beforeEach: heldCopy(false),
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole('button'));
    await waitFor(() => expect(canvas.getByRole('status')).toHaveTextContent('Could not copy'));
    await settled(canvasElement);
  },
};

/** Beside a name too long for its room, cut in its middle: what it copies is the whole text. */
export const BesideCut: Story = {
  args: { text: 'the-board-s-frame-on-the-kit-and-everything-under-it.stories.tsx', of: 'path' },
  beforeEach: heldCopy(true),
  render: (args) => (
    <Body size="small" component="div" style={{ width: 328 }} className="flex items-center gap-1 font-mono">
      <FileName name={args.text} />
      <CopyPress {...args} />
    </Body>
  ),
  play: async ({ args, canvas, canvasElement, userEvent }) => {
    const head = canvasElement.querySelector('[data-file-name] .truncate')!;
    await expect(head.scrollWidth, 'the name is cut').toBeGreaterThan(head.clientWidth);
    await userEvent.click(canvas.getByRole('button'));
    await waitFor(() => expect(canvas.getByRole('status')).toHaveTextContent('Copied'));
    await expect(document.body.dataset.written).toBe(args.text);
    atRest();
    await settled(canvasElement);
  },
};
