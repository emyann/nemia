import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { fits, gateIn, Placed, QUESTIONS_ASKS, type GateArgs } from '../../../.storybook/gate';
import { compared, holds } from '../../../.storybook/filesFrame';
import { FILES_VIEW, gateHandlers, handing, RISKS_VIEW, viewedCloseout } from '../../../.storybook/fixtures/gate';
import { CHANGES, HANDED_BY } from '../../../.storybook/fixtures/handed';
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

/** The gate's sections, in the order they are drawn. */
const sectionsOf = (root: HTMLElement) =>
  [...root.querySelectorAll('[data-gate-section]')].map((section) => section.getAttribute('data-gate-section'));

/** Four changes in one frame, right after the head and before the questions. */
export const Pairs: Story = {
  play: async ({ canvasElement }) => {
    await compared(canvasElement);
    await expect(sectionsOf(canvasElement)).toEqual(['files', 'decide', 'hands-on', 'budgets', 'word']);
    await expect(gateIn(canvasElement).getByRole('link', { name: 'Open wide' })).not.toHaveAttribute('target');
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
    await expect(sectionsOf(canvasElement)).toEqual(['decide', 'hands-on', 'budgets', 'word']);
  },
};

/** That the files stand once, inside what the step hands on, under the title its view gives them. */
async function placed(canvasElement: HTMLElement) {
  await compared(canvasElement);
  await expect(sectionsOf(canvasElement)).toEqual(['decide', 'hands-on', 'budgets', 'word']);
  await expect(canvasElement.querySelectorAll('[data-files-frame]')).toHaveLength(1);
  const handsOn = canvasElement.querySelector<HTMLElement>('[data-gate-section="hands-on"]')!;
  await expect(within(handsOn).getByRole('heading', { name: 'Files to look at', level: 4 })).toBeVisible();
  await expect(handsOn.querySelectorAll('[data-view-files] [data-plate]')).toHaveLength(4);
}

/** A view that places the files: the same frame, last in what the step hands on, and no section of files of the gate's own. */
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
    await expect(sectionsOf(canvasElement)).toEqual(['decide', 'hands-on', 'budgets', 'word']);
    await expect(canvasElement.querySelector('[data-view-files], [data-files-frame]')).toBeNull();
    await expect(within(canvasElement).queryByText('Files to look at')).toBeNull();
    await expect(canvasElement.querySelectorAll('[data-gate-view] [data-count]')).toHaveLength(2);
  },
};
