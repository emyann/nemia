import type { Meta, StoryObj } from '@storybook/react-vite';
import { Copy } from 'lucide-react';
import { useState } from 'react';
import { expect, fn, waitFor, within } from 'storybook/test';
import { Body, IconButton } from '../ds/index.ts';
import { compared, holds, lineOf } from '../../stories/filesFrame.ts';
import { Markdown } from './Markdown.tsx';
import type { FrameFile } from './FileStrip.tsx';
import { inATab } from '../facts/opens.ts';
import type { FileRead } from '../facts/viewContext.ts';
import { FilesFrame, type OtherFile } from './FilesFrame.tsx';
import { LONG_LOG, LONG_NOTE, NO_PICTURE, PAGE_BEFORE, PAGE_GROWN, PAGE_PICTURE, PHONE_PICTURE } from '../../stories/grounds.ts';

const PAGE = {
  id: 'page',
  kind: 'picture',
  name: 'inbox-empty.png',
  src: PAGE_PICTURE,
  thumb: PAGE_PICTURE,
  full: '/full/inbox-empty.png',
  says: "The inbox with no card: the empty state's words and its one action.",
} satisfies FrameFile;
const PAIR = {
  id: 'pair',
  kind: 'pair',
  name: 'catalogs-page-at-rest',
  before: PAGE_BEFORE,
  after: PAGE_PICTURE,
  thumb: PAGE_PICTURE,
  full: { before: '/full/rest-before.png', after: '/full/rest-after.png' },
  says: null,
} satisfies FrameFile;
const GROWN = {
  id: 'grown',
  kind: 'pair',
  name: 'catalogs-page-open',
  before: PAGE_BEFORE,
  after: PAGE_GROWN,
  thumb: PAGE_GROWN,
  full: { before: '/full/open-before.png', after: '/full/open-after.png' },
  says: null,
} satisfies FrameFile;
const PHONE = {
  id: 'phone',
  kind: 'picture',
  name: 'inbox-narrow.png',
  src: PHONE_PICTURE,
  thumb: PHONE_PICTURE,
  full: '/full/inbox-narrow.png',
  says: null,
} satisfies FrameFile;
const NOTE = { id: 'note', kind: 'text', name: 'notes.md', says: 'What was tried, and what was kept.' } satisfies FrameFile;
const DIFF = { id: 'diff', kind: 'text', name: 'inbox.diff', says: null } satisfies FrameFile;
const LOG = { id: 'log', kind: 'text', name: 'check.log', says: null } satisfies FrameFile;

const OTHERS: OtherFile[] = [
  { name: 'trace.zip', size: '2.1 MB', link: inATab('#trace') },
  { name: 'report.json', size: '48 KB', link: { href: '/?view=build%2Freport.json' } },
];

/** What each text of the stories holds. */
const SOURCES: Readonly<Record<string, string>> = {
  note: LONG_NOTE,
  log: LONG_LOG,
  diff: '--- a/inbox.ts\n+++ b/inbox.ts\n@@ -1,2 +1,2 @@\n-const empty = null;\n+const empty = words;\n export { empty };',
};

/** The frame `width` pixels wide, showing the file it is told to and reading the text it shows, as a page does. */
function Kept({ width, ...props }: Parameters<typeof FilesFrame>[0] & { width: number }) {
  const [shown, setShown] = useState(props.shown);
  const source = SOURCES[shown];
  const read: FileRead | null = props.read ?? (source === undefined ? null : { state: 'in', source });
  return (
    <div style={{ width }} data-place>
      <FilesFrame
        {...props}
        shown={shown}
        read={read}
        onShow={(id) => {
          props.onShow(id);
          setShown(id);
        }}
      />
    </div>
  );
}

/** The links to the pictures shown at their full size, by their words and where each leads, every one in a new tab. */
const fullsOf = (canvasElement: HTMLElement) =>
  [...lineOf(canvasElement).querySelectorAll('a[target="_blank"]')].map((link) => [link.textContent, link.getAttribute('href')]);

/** The story's frame at `width` pixels. */
const at = (width: number) => ((args) => <Kept {...args} width={width} />) satisfies Story['render'];

/** A list of files in one frame, one shown over a strip of them all. */
const meta: Meta<typeof FilesFrame> = {
  title: 'Look/FilesFrame',
  component: FilesFrame,
  args: {
    files: [PAIR, GROWN, { ...PAIR, id: 'third', name: 'catalogs-page-narrow' }, { ...PAIR, id: 'fourth', name: 'catalogs-page-wide' }],
    shown: 'pair',
    onShow: fn(),
    read: null,
    markdown: (source) => <Markdown>{source}</Markdown>,
    others: [],
  },
  render: (args) => <Kept {...args} width={540} />,
};
export default meta;

type Story = StoryObj<typeof FilesFrame>;

/** Takes the focus off what holds it, so the picture is of the part at rest. */
const atRest = () => document.activeElement instanceof HTMLElement && document.activeElement.blur();

/** Reads where the strip stands: at the right of the frame, or under it. */
const stripStands = async (root: HTMLElement, where: 'beside' | 'under') => {
  const [frame, strip] = ['[data-ticked-frame]', '[data-slot="carousel-scroller"]'].map((part) =>
    root.querySelector(part)!.getBoundingClientRect(),
  );
  if (where === 'beside') await expect(strip.left).toBeGreaterThanOrEqual(frame.right);
  else await expect(strip.top).toBeGreaterThanOrEqual(frame.bottom);
};

/** What a caller says at the left of the modes. */
const HEAD = (
  <Body size="medium" component="span" colorRole="on-surface-variant">
    4 changes · 8 pictures
  </Body>
);

/** Pairs in the step's panel: the arrows move the line on it and the file on a plate, and B swaps the pair. */
export const Pair: Story = {
  args: { head: HEAD },
  render: at(448),
  play: async ({ canvasElement, args, userEvent }) => {
    const canvas = within(canvasElement);
    await compared(canvasElement);
    await expect(lineOf(canvasElement)).toHaveTextContent('01/04 catalogs-page-at-rest 1440 × 900');
    await expect(fullsOf(canvasElement)).toEqual([
      ['Full before', '/full/rest-before.png'],
      ['Full after', '/full/rest-after.png'],
    ]);
    const thumb = canvas.getByRole('slider', { name: 'Wipe line' });
    thumb.focus();
    await userEvent.keyboard('{ArrowLeft}');
    await expect(thumb).toHaveValue('480');
    await expect(args.onShow).not.toHaveBeenCalled();
    await userEvent.keyboard('b');
    await expect(canvas.getByRole('button', { name: 'Show after' })).toHaveFocus();
    await userEvent.keyboard('{ArrowRight}');
    await expect(args.onShow).toHaveBeenLastCalledWith('grown');
    await expect(canvas.getByRole('button', { name: 'catalogs-page-open, shown' })).toHaveFocus();
    await compared(canvasElement);
    await expect(lineOf(canvasElement)).toHaveTextContent('02/04 catalogs-page-open 1440 × 900 → 1440 × 1200');
    await userEvent.keyboard('{ArrowLeft}');
    await expect(canvas.getByRole('button', { name: 'catalogs-page-at-rest, shown' })).toHaveFocus();
    await userEvent.keyboard('{Alt>}{ArrowRight}{/Alt}');
    await expect(canvas.getByRole('button', { name: 'catalogs-page-at-rest, shown' })).toHaveFocus();
    await compared(canvasElement);
    await userEvent.click(canvas.getByRole('radio', { name: 'Wipe' }));
    canvas.getByRole('button', { name: 'catalogs-page-at-rest, shown' }).focus();
    await userEvent.keyboard('b');
    await expect(canvas.getByRole('button', { name: 'Show after' })).toBeVisible();
    await userEvent.keyboard('b');
    await expect(canvas.getByRole('button', { name: 'Show before' })).toBeVisible();
    await userEvent.click(canvas.getByRole('radio', { name: 'Wipe' }));
    atRest();
  },
};

/**
 * Opened wide, in a dialog: the dialog's focus is taken, so an arrow changes the file with no press first, and the caller's control stands
 * at the end of the line.
 */
export const OpenedWide: Story = {
  args: {
    files: [PAIR, GROWN, PHONE],
    takesFocus: true,
    action: <IconButton size="small" variant="standard" icon={Copy} aria-label="Copy its address" />,
  },
  render: (args) => (
    <div role="dialog" aria-label="Files of a step" tabIndex={-1} className="outline-hidden">
      <Kept {...args} width={1030} />
    </div>
  ),
  play: async ({ canvasElement, userEvent }) => {
    const canvas = within(canvasElement);
    await compared(canvasElement);
    canvas.getByRole('dialog').focus();
    await userEvent.keyboard('{ArrowRight}');
    await waitFor(() => expect(lineOf(canvasElement)).toHaveTextContent('02/03 catalogs-page-open'));
    await stripStands(canvasElement, 'beside');
    await expect(canvas.getByRole('button', { name: 'Copy its address' })).toBeVisible();
    await userEvent.keyboard('{ArrowRight}');
    await waitFor(() => expect(lineOf(canvasElement)).toHaveTextContent('03/03 inbox-narrow.png 390 × 844'));
    await userEvent.keyboard('{ArrowLeft}{ArrowLeft}');
    await compared(canvasElement);
    atRest();
  },
};

/** One picture, new, with its bytes known: the word before its sentence, and its size said twice over, in pixels and in bytes. */
export const Marked: Story = {
  args: { files: [{ ...PAGE, mark: 'New', size: 214_016 }] },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(lineOf(canvasElement)).toHaveTextContent('inbox-empty.png 1440 × 900 · 209.0 KB'));
    await expect(canvasElement.querySelector('[data-file-said]')).toHaveTextContent(`New ${PAGE.says}`);
    await expect(canvasElement.querySelector('[data-slot="carousel"]'), 'one file alone has no strip').toBeNull();
  },
};

/** Every kind of file, gone through by the right arrow to the last, where it stays. */
export const EveryKind: Story = {
  args: { files: [PAGE, PAIR, PHONE, NOTE, DIFF, LOG], shown: 'page', others: OTHERS },
  play: async ({ canvasElement, userEvent }) => {
    const canvas = within(canvasElement);
    const line = lineOf(canvasElement);
    await waitFor(() => expect(line).toHaveTextContent('01/06 inbox-empty.png 1440 × 900'));
    canvas.getByRole('button', { name: 'inbox-empty.png, shown' }).focus();
    const next = [
      '02/06 catalogs-page-at-rest 1440 × 900',
      '03/06 inbox-narrow.png 390 × 844',
      '04/06 notes.md 214 lines',
      '05/06 inbox.diff 6 lines',
      '06/06 check.log last 40 of 1,208 lines',
      '06/06 check.log last 40 of 1,208 lines',
    ];
    for (const words of next) {
      await userEvent.keyboard('{ArrowRight}');
      await waitFor(() => expect(line).toHaveTextContent(words));
    }
    await userEvent.click(canvas.getByRole('button', { name: 'inbox-empty.png' }));
    await waitFor(() => expect(line).toHaveTextContent('01/06'));
    atRest();
    await expect(canvas.getByRole('link', { name: 'trace.zip · 2.1 MB' })).toHaveAttribute('target', '_blank');
    const here = canvas.getByRole('link', { name: 'report.json · 48 KB' });
    await expect(here).toHaveAttribute('href', '/?view=build%2Freport.json');
    await expect(here).not.toHaveAttribute('target');
  },
};

/** A tall picture, whole between dark bands. */
export const TallPicture: Story = {
  args: { files: [PHONE, PAGE], shown: 'phone' },
  play: async ({ canvasElement }) => {
    const picture = within(canvasElement).getByRole('img', { name: 'inbox-narrow.png' });
    await waitFor(() => expect(picture).toBeVisible());
    const { width, height } = picture.getBoundingClientRect();
    await expect(width / height).toBeCloseTo(390 / 844, 2);
  },
};

/** A markdown note: its first lines drawn, and how many are below. */
export const MarkdownNote: Story = {
  args: { files: [NOTE, PAGE], shown: 'note' },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole('heading', { name: 'The empty inbox' })).toBeVisible();
    await expect(within(canvasElement).getByText(/174 lines below/)).toBeInTheDocument();
  },
};

/** A log: its last line in view, and how many are above. Shift and an arrow extend a selection in it, and show no other file. */
export const Log: Story = {
  args: { files: [LOG, PAGE], shown: 'log' },
  play: async ({ canvasElement, args, userEvent }) => {
    const box = canvasElement.querySelector<HTMLElement>('[data-viewer="log"]')!;
    await expect(box.textContent).toMatch(/1,168 lines above/);
    await expect(box.textContent).toMatch(/1,207 tests passed$/);
    await expect(box.scrollTop).toBe(0);
    await expect(box.firstElementChild!.getBoundingClientRect().bottom).toBeLessThanOrEqual(box.getBoundingClientRect().bottom);
    await expect(lineOf(canvasElement)).toHaveTextContent('last 40 of 1,208 lines');
    box.focus();
    await userEvent.keyboard('{Shift>}{ArrowRight}{/Shift}');
    await expect(args.onShow).not.toHaveBeenCalled();
    await expect(box).toHaveFocus();
    atRest();
  },
};

/** One file alone: no strip and no number, and its picture at its full size in a new tab. */
export const OnePicture: Story = {
  args: { files: [PAGE], shown: 'page' },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(lineOf(canvasElement).textContent?.trim()).toBe('inbox-empty.png 1440 × 900Full size'));
    await expect(fullsOf(canvasElement)).toEqual([['Full size', '/full/inbox-empty.png']]);
    await expect(canvasElement.querySelector('[data-slot="carousel"]')).toBeNull();
  },
};

/** A picture that could not be read says so in the frame, and has no link to its full size. */
export const PictureFailed: Story = {
  args: { files: [{ ...PAGE, src: NO_PICTURE, thumb: NO_PICTURE }, PHONE], shown: 'page' },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(within(canvasElement).getByText(/could not be read/)).toBeVisible());
    await expect(lineOf(canvasElement)).toHaveTextContent(/^01\/02 inbox-empty\.png$/);
    await expect(fullsOf(canvasElement)).toEqual([]);
  },
};

/** In a narrow column, where the modes go under the head: the frame stays where it is from a pair to a picture, and back. */
export const Narrow: Story = {
  args: { files: [PAIR, PAGE, PHONE, NOTE, LOG], others: OTHERS, head: HEAD },
  render: at(360),
  play: async ({ canvasElement, userEvent }) => {
    const canvas = within(canvasElement);
    const top = () => canvasElement.querySelector('[data-ticked-frame]')!.getBoundingClientRect().top;
    await compared(canvasElement);
    await holds(canvasElement.querySelector('[data-place]')!);
    await stripStands(canvasElement, 'under');
    await expect(fullsOf(canvasElement)).toHaveLength(2);
    const onPair = top();
    await userEvent.click(canvas.getByRole('button', { name: 'inbox-empty.png' }));
    await waitFor(() => expect(lineOf(canvasElement)).toHaveTextContent('02/05 inbox-empty.png 1440 × 900'));
    await expect(top()).toBe(onPair);
    await expect(canvas.queryByRole('radio', { name: 'Wipe' })).toBeNull();
    await userEvent.click(canvas.getByRole('button', { name: 'catalogs-page-at-rest' }));
    await compared(canvasElement);
    await expect(top()).toBe(onPair);
    atRest();
  },
};

/** Very wide, drawn at 7 tenths so the whole of it is seen: the frame stops at 70% of the window's height. */
export const VeryWide: Story = {
  args: { files: [PAIR, PAGE, PHONE, NOTE, LOG] },
  render: (args) => (
    <div style={{ zoom: 0.7 }}>
      <Kept {...args} width={1600} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    await compared(canvasElement);
    await holds(canvasElement.querySelector('[data-place]')!);
    await stripStands(canvasElement, 'beside');
    const frame = canvasElement.querySelector('[data-ticked-frame]')!.getBoundingClientRect();
    await expect(frame.height).toBeLessThanOrEqual(innerHeight * 0.7 + 1);
  },
};
