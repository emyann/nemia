import type { CSSProperties } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, userEvent, waitFor, within } from 'storybook/test';
import { INTENT, PR, closeoutRun } from '../../../.storybook/fixtures/closeout';
import { atRestRun } from '../../../.storybook/fixtures/viewContext';
import { Unread } from '../../../.storybook/unread';
import { CloseoutDigest } from './CloseoutDigest';

/**
 * What a step's closeout says in a few lines, read from its declared fields alone: the thing it makes and the steps that take it, its
 * lead clamped to three lines, a count for each list that holds something, its choice, its links, and the outlined button that reads
 * the whole. Nothing moves.
 */
const meta: Meta<{ width: number }> = {
  title: 'Run/CloseoutDigest',
  args: { width: 1100 },
  render: ({ width }) => <Digest width={width} />,
};
export default meta;

type Story = StoryObj<{ width: number }>;

/** The digest of the closeout `run`, in a column `width` pixels wide. */
function Digest({ width, run = closeoutRun({ values: [PR] }) }: { width: number; run?: ReturnType<typeof closeoutRun> }) {
  const style: CSSProperties = { width, maxWidth: '100%' };
  return (
    <Unread>
      <div style={style}>
        <CloseoutDigest run={atRestRun()} step={run.step} gave={run.gave} />
      </div>
    </Unread>
  );
}

/** A spec, wide: its thing and its taker, its goal cut at three lines, a count for each list that holds something, and Read the spec. */
export const Spec: Story = {
  play: async ({ canvasElement }) => {
    const digest = canvasElement.querySelector('[data-closeout-digest]')!;
    await expect(digest.querySelector('[data-cut-tag]')?.textContent).toBe('spec');
    await expect(digest.textContent).toContain('→ implement');
    await expect(digest.querySelector('[data-digest-lead]')).toHaveClass('line-clamp-3');
    await expect(digest.querySelector('[data-digest-count="constraints"]')?.textContent).toBe('6 constraints');
    await expect(digest.querySelector('[data-digest-count="risks"]'), 'an empty list is not counted').toBeNull();
    await expect(digest.querySelector('[data-digest-choice]')?.textContent).toContain('spec');
    await expect(digest.querySelector('[data-digest-link]')).toHaveAttribute('href', PR.link);
    await expect(within(digest as HTMLElement).getByRole('button', { name: 'Read the spec' })).toBeVisible();
  },
};

/** The same at a phone's width: the counts wrap and the button stands on its own row. */
export const Narrow: Story = {
  args: { width: 360 },
  play: async ({ canvasElement }) => {
    const digest = canvasElement.querySelector<HTMLElement>('[data-closeout-digest]')!;
    await expect(digest.scrollWidth).toBeLessThanOrEqual(digest.clientWidth);
    await expect(within(digest).getByRole('button', { name: 'Read the spec' })).toBeVisible();
  },
};

/** A step that declares no thing: no tag, and the button says Read it all. */
export const NoThing: Story = {
  render: ({ width }) => <Digest width={width} run={closeoutRun({ thing: null })} />,
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole('button', { name: 'Read it all' })).toBeVisible();
    await expect(canvasElement.querySelector('[data-cut-tag]')).toBeNull();
  },
};

/** A closeout with no prose and no list: only the button. */
export const Bare: Story = {
  render: ({ width }) => (
    <Digest width={width} run={closeoutRun({ output: { handsOver: 'spec' }, schema: { handsOver: { type: 'string', enum: ['spec'] } } })} />
  ),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-digest-lead]')).toBeNull();
    await expect(canvasElement.querySelector('[data-digest-count]')).toBeNull();
  },
};

/** Read the spec opens the reader over the page, in the kit's modal side sheet. */
export const Reads: Story = {
  tags: ['overlay'],
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Read the spec' }));
    const sheet = await screen.findByRole('dialog');
    await waitFor(() => expect(sheet.querySelector('[data-closeout-reader]')).not.toBeNull());
  },
};

/** An intent: its title leads, its choice is the word it hands over, its open question is counted. */
export const Intent: Story = {
  render: ({ width }) => (
    <Digest
      width={width}
      run={closeoutRun({
        thing: 'intent',
        output: { ...INTENT.output },
        schema: { ...INTENT.schema },
        shapes: { ...INTENT.shapes },
        questions: [...INTENT.questions],
        values: [PR],
      })}
    />
  ),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-digest-lead="title"]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-digest-choice]')?.textContent).toContain('intent');
    await expect(canvasElement.querySelector('[data-digest-count="open"]')?.textContent).toBe('1 open');
  },
};
