import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor, within } from 'storybook/test';
import type { WaitBlock } from '@/lib/bell';
import { WaitReason } from './WaitReason';
import { tabTo } from '../../../.storybook/play';

/** A reason of one short line. */
const SHORT = 'The branch does not merge.';

/** A reason of several lines, as a check writes one: what went wrong, then each place. */
const LONG = [
  'Two jobs failed on the commit that was pushed.',
  '',
  'test: packages/orders/test/total.test.ts, a total of no lines is 0',
  'types: packages/orders/src/total.ts, 14:3',
  '',
  'The last line, reached once the whole is open.',
].join('\n');

/** A word with no space, longer than any row it stands in. */
const WORD = `https://example.com/${'a-long-address-'.repeat(20)}end`;

/** What a story draws: what blocks, and the room it has. */
type Args = { blocks: WaitBlock[]; width: number };

/** One thing that blocks. */
const block = (message: string, fix: string | null = 'Check again', step = 'review') => ({ step, message, fix }) satisfies WaitBlock;

/**
 * Why a run waits, as the lists of what waits on you say it, in a narrow row (328 px, a sheet's or a phone's) and a wide one (960 px). The
 * stories run under reduced motion, where the fold is drawn at once; opened by a person who takes motion, it unrolls from its press.
 */
const meta: Meta<Args> = {
  title: 'Run/WaitReason',
  args: { blocks: [block(SHORT)], width: 328 },
  render: ({ blocks, width }) => (
    <div style={{ width }}>
      <WaitReason blocks={blocks} />
    </div>
  ),
};
export default meta;

type Story = StoryObj<Args>;

/** The one part drawn in the story, its box. */
const part = (canvasElement: HTMLElement) => canvasElement.querySelector<HTMLElement>('[data-wait-reason]')!;

/** That nothing drawn runs past the part's box. */
const fits = async (canvasElement: HTMLElement) => {
  const box = part(canvasElement);
  await expect(box.scrollWidth, 'nothing runs past its box').toBeLessThanOrEqual(box.clientWidth);
};

/** Opens the one long reason by the keyboard, and reads that its whole text is drawn, its last line in the box. */
const opens = async ({ canvasElement, userEvent }: Parameters<NonNullable<Story['play']>>[0]) => {
  await waitFor(() => expect(within(canvasElement).getByRole('button', { name: 'Read more' })).toBeVisible());
  await tabTo(userEvent, 'reasonMore');
  await userEvent.keyboard('{Enter}');
  const press = within(canvasElement).getByRole('button', { name: 'Show less' });
  await expect(press).toHaveAttribute('aria-expanded', 'true');
  await expect(press).toHaveFocus();
  const panel = canvasElement.querySelector<HTMLElement>('[data-slot="disclosure-panel"]')!;
  await waitFor(() => expect(panel.clientHeight, 'the whole text is drawn').toBeGreaterThanOrEqual(panel.scrollHeight));
  await expect(panel).toBeVisible();
  await fits(canvasElement);
};

/** A reason of one short line has no press; its fix is named under it. */
export const Short: Story = {
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText(SHORT)).toBeVisible();
    await expect(canvasElement.querySelector('[data-fix]')).toHaveTextContent('Fix: Check again');
    await expect(within(canvasElement).queryByRole('button')).toBeNull();
    await fits(canvasElement);
  },
};

/** The same in a wide row: the fix at the reason's right. */
export const ShortWide: Story = {
  args: { width: 960 },
  play: async ({ canvasElement }) => {
    const reason = canvasElement.querySelector('[data-reason]')!.getBoundingClientRect();
    const fix = canvasElement.querySelector('[data-fix]')!.getBoundingClientRect();
    await expect(fix.left).toBeGreaterThanOrEqual(reason.right);
    await fits(canvasElement);
  },
};

/** A long reason shows its first two lines and the press that opens it. */
export const LongClosed: Story = {
  args: { blocks: [block(LONG)] },
  play: async ({ canvasElement }) => {
    const press = await within(canvasElement).findByRole('button', { name: 'Read more' });
    await expect(press).toHaveAttribute('aria-expanded', 'false');
    const short = canvasElement.querySelector<HTMLElement>('[data-reason-short]')!;
    await expect(short.clientHeight).toBe(2 * Number.parseFloat(getComputedStyle(short).lineHeight));
    await fits(canvasElement);
  },
};

/** The same opened by the keyboard: the whole text, its line breaks kept, and the focus still on the press. */
export const LongOpened: Story = { args: { blocks: [block(LONG)] }, play: opens };

/** The same opened in a wide row. */
export const LongOpenedWide: Story = { args: { blocks: [block(LONG)], width: 960 }, play: opens };

/** A reason whose writer gave no fix: nothing is said of one. */
export const NoFix: Story = {
  args: { blocks: [block(SHORT, null)] },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-fix]')).toBeNull();
  },
};

/** Two things block: each with its own fix. */
export const Two: Story = {
  args: { blocks: [block(LONG), block(SHORT, 'Bring the base in', 'land')], width: 960 },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll('[data-blocks]')).toHaveLength(2);
    await expect(await within(canvasElement).findAllByRole('button')).toHaveLength(1);
    await fits(canvasElement);
  },
};

/** One word longer than the row: it breaks, folds, and opens whole. */
export const LongWord: Story = { args: { blocks: [block(WORD)] }, play: opens };
