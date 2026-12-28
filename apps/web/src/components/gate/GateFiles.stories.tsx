import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { drawnIn, fits, gateIn, Placed, QUESTIONS_ASKS, type GateArgs } from '../../../.storybook/gate';
import { compared, holds } from 'ui/stories/filesFrame';
import { FILES_VIEW, gateHandlers, handing, RISKS_VIEW, viewedCloseout } from '../../../.storybook/fixtures/gate';
import { CHANGES, FINDINGS, HANDED_BY } from 'ui/stories/handed';
import { barValue } from '@/lib/bar';

/** A gate whose step handed on files: seen before anything is answered. Nothing moves but what the frame moves. */
const meta: Meta<GateArgs> = {
  title: 'Run/GateFiles',
  tags: ['network'],
  parameters: { msw: gateHandlers(), at: `/?bar=${barValue({ kind: 'run', run: HANDED_BY.run })}` },
  args: { ...QUESTIONS_ASKS, closeout: handing(CHANGES), place: 'sheet', width: 720 },
  render: (args) => <Placed {...args} />,
};
export default meta;

type Story = StoryObj<GateArgs>;

/** Four changes in one frame, right after the head and before the questions. */
export const Pairs: Story = {
  play: async ({ canvasElement }) => {
    await compared(canvasElement);
    await expect(drawnIn(canvasElement)).toEqual(['Files', 'Questions', 'It hands on', 'Budgets', 'word']);
    await expect(gateIn(canvasElement).getByRole('link', { name: 'Open wide' })).not.toHaveAttribute('target');
  },
};

/** A step that handed on JSON alone, which the frame does not show here: no heading is left over it, and the spec's page links it. */
export const NoneToFrame: Story = {
  args: { closeout: handing([FINDINGS]) },
  play: async ({ canvasElement }) => {
    await expect(drawnIn(canvasElement)).toEqual(['Questions', 'It hands on', 'Budgets', 'word']);
    await expect(canvasElement.querySelector('[data-view-files]')).toBeNull();
  },
};

export const PairsNarrow: Story = {
  args: { width: 360 },
  play: async ({ canvasElement }) => {
    await compared(canvasElement);
    await fits(canvasElement);
    await holds(canvasElement.querySelector<HTMLElement>('[data-gate]')!);
  },
};

/** In her chat, on a page that is not the run's: the frame opens wide on the run's own page, in a new tab, so the answer is kept. */
export const InTheChat: Story = {
  args: { place: 'chat', width: 440 },
  parameters: { at: '/' },
  play: async ({ canvasElement }) => {
    await compared(canvasElement);
    await fits(canvasElement);
    const open = within(canvasElement).getByRole('link', { name: 'Open wide' });
    await expect(open).toHaveAttribute('href', '/runs/r-1?view=design%2Fpage-at-rest-after.png');
    await expect(open).toHaveAttribute('target', '_blank');
  },
};

/** A step whose author wrote a view for its gate that places no file: the view shows what it places, and none is shown beside it. */
export const PlacedByAView: Story = {
  args: { closeout: viewedCloseout([], RISKS_VIEW, CHANGES) },
  play: async ({ canvasElement }) => {
    await expect(drawnIn(canvasElement)).toEqual(['Questions', 'Budgets', 'word']);
  },
};

/** That the files stand once, where its view places them, under the title its view gives them. */
async function placed(canvasElement: HTMLElement) {
  await compared(canvasElement);
  await expect(drawnIn(canvasElement)).toEqual(['Files to look at', 'Questions', 'Budgets', 'word']);
  await expect(canvasElement.querySelectorAll('[data-files-frame]')).toHaveLength(1);
  const view = canvasElement.querySelector<HTMLElement>('[data-gate-view]')!;
  await expect(within(view).getByRole('heading', { name: 'Files to look at', level: 3 })).toBeVisible();
  await expect(view.querySelectorAll('[data-view-files] [data-plate]')).toHaveLength(4);
}

/** A view that places the files: the same frame, where the view has it, and what it leaves out after it. */
export const PlacedByItsView: Story = {
  args: { closeout: viewedCloseout([], FILES_VIEW, CHANGES) },
  play: async ({ canvasElement }) => {
    await placed(canvasElement);
    await expect(gateIn(canvasElement).getByRole('link', { name: 'Open wide' })).not.toHaveAttribute('target');
  },
};

/** The same in a phone's column. */
export const PlacedByItsViewNarrow: Story = {
  args: { ...PlacedByItsView.args, width: 360 },
  play: async ({ canvasElement }) => {
    await placed(canvasElement);
    await fits(canvasElement);
    await holds(canvasElement.querySelector<HTMLElement>('[data-gate]')!);
  },
};

/** That view where the step handed on no file: neither the title nor the frame, and the rest of the view as it is. */
export const NoFileInItsView: Story = {
  args: { closeout: viewedCloseout([], FILES_VIEW) },
  play: async ({ canvasElement }) => {
    await expect(drawnIn(canvasElement)).toEqual(['Questions', 'Budgets', 'word']);
    await expect(canvasElement.querySelector('[data-view-files], [data-files-frame]')).toBeNull();
    await expect(within(canvasElement).queryByText('Files to look at')).toBeNull();
    await expect(canvasElement.querySelectorAll('[data-gate-view] [data-count]')).toHaveLength(2);
  },
};
