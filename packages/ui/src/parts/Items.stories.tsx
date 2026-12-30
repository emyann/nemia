import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import type { ViewPartProps } from 'objects';
import { Items } from './Items.tsx';

/** A list of objects and the keys that name and tag one, drawn in a box `width` pixels wide, which scrolls past a `height` it is given. */
type Shown = ViewPartProps['Items'] & { width: number; height?: number };

/**
 * A list of objects read one at a time: the items by name and tag, and the one picked read whole, beside the list where its container has
 * room and under its row where it has not. A press moves once: the row's ground turns over and its fields unfold from it.
 */
const meta: Meta<Shown> = {
  title: 'Run/Items',
  render: ({ width, height, ...props }) => (
    <div style={{ width, height, maxWidth: '100%', overflowY: height === undefined ? undefined : 'auto' }} data-box>
      <Items {...props} />
    </div>
  ),
};
export default meta;

type Story = StoryObj<Shown>;

/** One thing found in a file. */
const found = (file: string, line: number | null, kind: string, what: string, sure = true) => ({ file, line, kind, what, sure });

const MANY = [
  found(
    'packages/shop/src/basket.ts',
    199,
    'behaviour',
    'An order with no address is accepted. The **total** is right, and nothing says where it goes.',
  ),
  found('packages/shop/src/checkout/refund.ts', 58, 'behaviour', 'A refund with no reason is served with an empty one.', false),
  found('packages/shop/src/basket.ts', 407, 'behaviour', 'A code typed in lower case is refused.'),
  found('packages/shop/test/refund.test.ts', 290, 'test', 'No test refunds an order twice.'),
  found('packages/shop/README.md', 2659, 'other', 'The page names a command that is gone.'),
  found('packages/shop/src/checkout/a-name-too-long-for-the-row-that-holds-it.ts', 11, 'placement', 'It reads the clock itself.'),
  found('docs/README.md', null, 'other', ''),
];

const NAMED = { name: ['file', 'line'], tag: 'kind' };

const LONG = [
  {
    title: 'What a person reads first, said in a sentence that no row can hold whole and that the list therefore cuts',
    body: `${'The report says it once and at length, since the reader has only this to go by. '.repeat(14)}

It ends on a list:

- the first thing to look at, \`packages/shop/src/checkout/a-name-too-long-for-the-row-that-holds-it.ts\`
- and an address, https://example.test/a/path/that/runs/on/with/no/space/for/longer/than/a/narrow/column/is/wide`,
    seen: ['once', 'twice'],
    cost: { spent: '$3.10', cap: '$10.00' },
  },
  { title: 'A short one', body: 'Said in a line.', seen: [], cost: null },
];

/** The parts of a story: its box, and the rows and the one detail in it. */
const partsIn = (canvasElement: HTMLElement) => {
  const box = canvasElement.querySelector<HTMLElement>('[data-items]')!;
  const details = () => [...box.querySelectorAll<HTMLElement>('[data-item-detail]')];
  return { box, rows: within(box).getAllByRole('button'), details };
};

/** That one item is picked, the one at `at`, its detail alone drawn and seen whole, and nothing runs past the box. */
async function pickedAt(canvasElement: HTMLElement, at: number) {
  const { box, rows, details } = partsIn(canvasElement);
  await waitFor(() => expect(details().length).toBe(1));
  await expect(rows.map((row) => row.getAttribute('aria-expanded'))).toEqual(rows.map((_, i) => String(i === at)));
  await expect(document.getElementById(rows[at].getAttribute('aria-controls')!)?.contains(details()[0])).toBe(true);
  await waitFor(() => expect(getComputedStyle(details()[0]).opacity).toBe('1'));
  await expect(details()[0].clientHeight).toBeGreaterThanOrEqual(details()[0].querySelector('dl')!.offsetHeight);
  await expect(box.scrollWidth).toBeLessThanOrEqual(box.clientWidth);
  return { box, row: rows[at].getBoundingClientRect(), detail: details()[0].getBoundingClientRect() };
}

/** Presses the last item by the pointer, then the second by the keyboard, and says where the last one's fields were drawn. */
async function pressed(canvasElement: HTMLElement) {
  const { rows } = partsIn(canvasElement);
  await pickedAt(canvasElement, 0);
  await userEvent.click(rows.at(-1)!);
  const last = await pickedAt(canvasElement, rows.length - 1);
  rows[1].focus();
  await userEvent.keyboard('{Enter}');
  await pickedAt(canvasElement, 1);
  await userEvent.click(rows[0]);
  await pickedAt(canvasElement, 0);
  rows[0].blur();
  return last;
}

/** Wide: the picked item's fields beside the list, from its top, whichever item is picked. */
export const Wide: Story = {
  args: { ...NAMED, items: MANY, width: 720 },
  play: async ({ canvasElement }) => {
    const { box, row, detail } = await pressed(canvasElement);
    await expect(detail.left).toBeGreaterThanOrEqual(row.right);
    await expect(detail.top - box.getBoundingClientRect().top, 'its top is the list’s').toBeLessThan(4);
  },
};

/** A list longer than the box that scrolls it: the last item's fields stand at the box's top, in view, however far down its row is. */
export const Scrolled: Story = {
  args: {
    ...NAMED,
    items: Array.from({ length: 30 }, (_, i) => found(`src/file-${i + 1}.ts`, i + 1, 'other', `What was found in file ${i + 1}.`)),
    width: 720,
    height: 360,
  },
  play: async ({ canvasElement }) => {
    const scroller = canvasElement.querySelector<HTMLElement>('[data-box]')!;
    const { rows } = partsIn(canvasElement);
    scroller.scrollTop = scroller.scrollHeight;
    await userEvent.click(rows.at(-1)!);
    rows.at(-1)!.blur();
    const { box, detail } = await pickedAt(canvasElement, rows.length - 1);
    const seen = scroller.getBoundingClientRect();
    await expect(box.getBoundingClientRect().top, 'the list’s own top is scrolled past').toBeLessThan(seen.top - detail.height);
    await expect(detail.top, 'its top is in the box').toBeGreaterThanOrEqual(seen.top - 1);
    await expect(detail.bottom).toBeLessThanOrEqual(seen.bottom + 1);
  },
};

/** Narrow: the picked item opens under its row, its keys over their values. */
export const Narrow: Story = {
  args: { ...NAMED, items: MANY, width: 328 },
  play: async ({ canvasElement }) => {
    const { row, detail } = await pressed(canvasElement);
    await waitFor(() => expect(Math.abs(detail.top - row.bottom)).toBeLessThan(2));
    await expect(Math.abs(detail.left - row.left)).toBeLessThan(2);
  },
};

/** One item: picked, its fields drawn. */
export const One: Story = {
  args: { ...NAMED, items: MANY.slice(0, 1), width: 720 },
  play: async ({ canvasElement }) => void (await pickedAt(canvasElement, 0)),
};

/** One item where it is narrow. */
export const OneNarrow: Story = { ...One, args: { ...NAMED, items: MANY.slice(0, 1), width: 328 } };

/** A long text: cut to a line in the list, whole in the fields, with a list and an object among them. */
export const LongText: Story = {
  args: { name: ['title'], tag: null, items: LONG, width: 720 },
  play: async ({ canvasElement }) => {
    const { box } = await pickedAt(canvasElement, 0);
    const field = box.querySelector<HTMLElement>('[data-item-field="body"]')!;
    await expect(field.textContent).toContain('narrow/column/is/wide');
    for (const part of [field, ...field.querySelectorAll<HTMLElement>('p, li, code')])
      await expect(part.getBoundingClientRect().right, 'nothing is clipped').toBeLessThanOrEqual(box.getBoundingClientRect().right);
  },
};

/** The same where it is narrow. */
export const LongTextNarrow: Story = { ...LongText, args: { name: ['title'], tag: null, items: LONG, width: 328 } };

/** A list whose schema names no key: each item by its first text, or by its place. */
export const Unnamed: Story = {
  args: {
    name: [],
    tag: null,
    items: [
      { handed: 12, step: 'draw' },
      { handed: 6, opened: 5 },
    ],
    width: 720,
  },
  play: async ({ canvasElement }) => {
    await pickedAt(canvasElement, 0);
    await expect(partsIn(canvasElement).rows.map((row) => row.textContent)).toEqual(['draw', '2']);
  },
};
