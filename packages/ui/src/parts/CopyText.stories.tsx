import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor } from 'storybook/test';
import { Title } from '../ds/index.ts';
import { atRest, tipOf } from '../../stories/play.ts';
import { CopyText } from './CopyText.tsx';
import { ON_CARD } from '../../stories/grounds.ts';

/** A text with the control that copies it: an id short, whole, under a title or wrapped, and a command or a code in its box. */
const meta: Meta = { title: 'Look/CopyText' };
export default meta;

/**
 * Each id the story drawn in `canvas` holds, as its box is laid out: its edge, its room and how tall it is; and its glyph, twelve
 * pixels across and seven from the id, on a line no taller than the id.
 */
async function idsHold(canvas: HTMLElement, boxes: readonly string[]) {
  await document.fonts.ready;
  const found = [...canvas.querySelectorAll<HTMLElement>('[data-run-id]')].map((id) => {
    const style = getComputedStyle(id);
    return `${id.textContent}: ${style.borderTopWidth}, ${style.paddingLeft} ${style.paddingRight}, ${id.getBoundingClientRect().height}px tall`;
  });
  await expect(found).toEqual(boxes);
  const drawn = [...canvas.querySelectorAll('[data-copy-text]')].map((copy) => {
    const [glyph, id] = ['[data-copy-glyph]', '[data-run-id]'].map((part) => copy.querySelector(part)!.getBoundingClientRect());
    return `glyph ${glyph.width} by ${glyph.height}, ${Math.round(glyph.left - id.right)} from the id, on a line ${copy.getBoundingClientRect().height} tall`;
  });
  await expect(drawn, 'the glyph is 12 pixels across, 7 from the id, and the line is no taller than the id').toEqual(
    boxes.map((box) => `glyph 12 by 12, 7 from the id, on a line ${/(\d+)px tall$/.exec(box)?.[1]} tall`),
  );
}

/** The ink of the short id drawn in `canvas`, as the page computes it. */
const inkOf = (canvas: HTMLElement) => getComputedStyle(canvas.querySelector('[data-run-id]')!).color;

/** The hue of a session at work, as the page computes it. */
const aliveOf = () => {
  const probe = document.createElement('i');
  probe.style.color = 'var(--meaning-alive)';
  document.body.append(probe);
  const said = getComputedStyle(probe).color;
  probe.remove();
  return said;
};

/** The short id's ink as it is at rest, whatever was just copied. */
const KEPT_INK = '[data-copied] [data-run-id] { color: var(--md-sys-color-on-surface-variant) !important; }';

/**
 * The short id: its last four characters in no box, quiet beside a title, the whole id in the kit's tooltip the keyboard's focus
 * opens; and its ink takes the hue of a session at work for the moment after a copy, on a clipboard that takes anything, and its own
 * back at rest: an ink kept as it was is seen.
 */
export const Short: StoryObj<typeof CopyText> = {
  args: { text: 'the-tool-errors-panels-2e13', short: true },
  play: async ({ canvasElement, userEvent }) => {
    await idsHold(canvasElement, ['2e13: 0px, 0px 0px, 18px tall']);
    const id = canvasElement.querySelector('[data-run-id]')!;
    await expect(await tipOf(userEvent, id), "the whole id in the kit's tooltip").toHaveTextContent('the-tool-errors-panels-2e13');
    await expect(id).not.toHaveAttribute('title');
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => {} }, configurable: true });
    const [rest, alive] = [inkOf(canvasElement), aliveOf()];
    await expect(rest, `at rest the id is no hue of a session at work: ${rest}`).not.toBe(alive);
    await userEvent.click(canvasElement.querySelector('button')!);
    await waitFor(() => expect(canvasElement.querySelector('[data-copied]')).not.toBeNull());
    await waitFor(() => expect(inkOf(canvasElement), 'just copied, its ink is the hue of a session at work').toBe(alive));
    const kept = document.createElement('style');
    kept.textContent = KEPT_INK;
    document.head.append(kept);
    try {
      await waitFor(() => expect(inkOf(canvasElement), 'an id left in its own ink: seen').toBe(rest));
    } finally {
      kept.remove();
    }
    await waitFor(() => expect(canvasElement.querySelector('[data-copied]'), 'the copied moment ends').toBeNull(), { timeout: 3000 });
    atRest();
  },
  render: (args) => (
    <div data-id-ground style={ON_CARD}>
      <CopyText {...args} />
    </div>
  ),
};

/** The whole id, in no box. */
export const Whole: StoryObj<typeof CopyText> = {
  args: { text: 'lay-the-diamond-top-e2e4' },
  play: ({ canvasElement }) => idsHold(canvasElement, ['lay-the-diamond-top-e2e4: 0px, 0px 0px, 18px tall']),
  render: (args) => (
    <div data-id-ground style={ON_CARD}>
      <CopyText {...args} />
    </div>
  ),
};

/** The whole id under a run's title, four pixels from it, as a card lays it out: the line it stands on is as tall as the id. */
export const UnderTitle: StoryObj<typeof CopyText> = {
  args: { text: 'lay-the-diamond-top-e2e4' },
  play: async ({ canvasElement }) => {
    await idsHold(canvasElement, ['lay-the-diamond-top-e2e4: 0px, 0px 0px, 18px tall']);
    const [title, copy] = [...canvasElement.querySelector('[data-under-title]')!.children].map((child) => child.getBoundingClientRect());
    await expect(copy.top - title.bottom, 'under a title, the id stands four pixels from it').toBe(4);
  },
  render: (args) => (
    <div data-id-ground style={ON_CARD}>
      <div data-under-title style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 4 }}>
        <Title component="span" size="medium">
          Lay the diamond top
        </Title>
        <CopyText {...args} />
      </div>
    </div>
  ),
};

/** Two whole ids of different lengths given one room, as the rows of a table hold them: their controls stand at one edge. */
export const Lined: StoryObj<typeof CopyText> = {
  args: { text: 'lay-the-diamond-top-e2e4', room: 33 },
  play: ({ canvasElement }) =>
    idsHold(canvasElement, [
      'lay-the-diamond-top-e2e4: 0px, 0px 0px, 18px tall',
      'the-board-s-frame-on-the-kit-04ys: 0px, 0px 0px, 18px tall',
    ]),
  render: (args) => (
    <div data-id-ground style={ON_CARD}>
      <div data-lined style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 16 }}>
        <CopyText {...args} />
        <CopyText {...args} text="the-board-s-frame-on-the-kit-04ys" />
      </div>
    </div>
  ),
};

/** A card's name, copied the same way: the control says it copies a card name, never a run id. */
export const OfACard: StoryObj<typeof CopyText> = {
  args: { text: 'decode-the-reads', of: 'card' },
  render: (args) => (
    <div style={ON_CARD}>
      <CopyText {...args} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('button')).toHaveAccessibleName('Copy the card name decode-the-reads');
  },
};

/** A command longer than its room, with `wrap`: it breaks between its words, never at a hyphen inside a flag or a value. */
export const CommandWraps: StoryObj<{ text: string }> = {
  args: { text: 'shop upgrade the-corner --add-on card-payments --to 18.0.0' },
  render: (args) => (
    <div data-box style={{ width: '14rem' }}>
      <CopyText text={args.text} of="command" wrap />
    </div>
  ),
  play: async ({ canvasElement }) => {
    await document.fonts.ready;
    const id = canvasElement.querySelector('[data-run-id]')!;
    const line = parseFloat(getComputedStyle(id).lineHeight);
    await expect(id.getBoundingClientRect().height, 'it wraps').toBeGreaterThan(line * 1.5);
    for (const word of id.children) await expect(word.getBoundingClientRect().height, word.textContent).toBeLessThan(line * 1.5);
    await expect(id).toHaveTextContent('shop upgrade the-corner --add-on card-payments --to 18.0.0');
  },
};

/** A card name longer than its room, with `wrap`: the id breaks across lines and the control stays inside the box beside it. */
export const Wraps: StoryObj<{ text: string }> = {
  args: { text: 'tools-touched-runs-at-most-h-a599' },
  render: (args) => (
    <div data-box style={{ width: '12rem' }}>
      <CopyText text={args.text} of="card" wrap />
    </div>
  ),
  play: async ({ canvasElement }) => {
    await document.fonts.ready;
    const box = canvasElement.querySelector('[data-box]')!.getBoundingClientRect();
    const button = canvasElement.querySelector('button')!.getBoundingClientRect();
    const id = canvasElement.querySelector('[data-run-id]')!;
    await expect(button.right).toBeLessThanOrEqual(box.right + 0.5);
    await expect(id.getBoundingClientRect().height).toBeGreaterThan(parseFloat(getComputedStyle(id).lineHeight) * 1.5);
  },
};

/** A command of several lines: its first is longer than a phone, one is indented, and its last must stand alone. */
const LINES = [
  "sudo tee /etc/tool.d/profile <<'EOF' && sudo tool-loader --replace /etc/tool.d/profile",
  'profile tool {',
  '  allow,',
  '}',
  'EOF',
].join('\n');

/** A boxed text in a room `width` pixels wide: its words as they are copied, and it and its control inside the room. */
const boxed = (kind: 'box' | 'code' | 'line', text: string, width: number) =>
  ({
    render: () => (
      <div data-box style={{ width }}>
        <CopyText text={text} of={kind === 'code' ? 'code' : 'command'} boxed={kind} />
      </div>
    ),
    play: async ({ canvasElement }) => {
      const box = canvasElement.querySelector('[data-box]')!;
      await expect(box.querySelector('code')!.innerText).toBe(text);
      const edge = box.getBoundingClientRect().right;
      for (const one of box.querySelectorAll('code, button')) await expect(one.getBoundingClientRect().right).toBeLessThanOrEqual(edge);
    },
  }) satisfies StoryObj;

/** A command of several lines in a box, each drawn on its own, as they are pasted. */
export const Lines = boxed('box', LINES, 760);

/** The same at a phone's width: a long line wraps in the box. */
export const LinesNarrow = boxed('box', LINES, 328);

/** A code to read off the screen and type elsewhere: larger, its characters apart. */
export const Code = boxed('code', 'WXYZ-1234', 328);

/** A command on one line that fills its room, the control at its edge. */
export const Line = boxed('line', 'shop open the-corner', 760);

/** The same longer than a phone: the line scrolls in its box. */
export const LineNarrow = boxed('line', 'shop upgrade the-corner --add-on card-payments --to 18.0.0', 328);
