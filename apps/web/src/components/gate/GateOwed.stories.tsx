import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor, within } from 'storybook/test';
import { compared, holds, lineOf } from 'ui/stories/filesFrame';
import { fits, gateIn, Placed, type GateArgs } from '../../../.storybook/gate';
import { gateHandlers } from '../../../.storybook/fixtures/gate';
import { OWED, owed } from 'ui/stories/asked';
import { user } from '../../../.storybook/gateRole';

/**
 * A gate that asks a yes for each file its branch changed, before anything is answered: the files alone, and what is left. What answers
 * do, and what they send, is `Run/GateOwedAnswer`'s.
 */
const meta: Meta<GateArgs> = {
  title: 'Run/GateOwed',
  tags: ['network'],
  parameters: { msw: gateHandlers() },
  args: { files: owed(OWED.home), place: 'page', width: 1200 },
  render: (args) => <Placed {...args} />,
};
export default meta;

type Story = StoryObj<GateArgs>;

/** The section of the files, and what it says is left. */
const sectionOf = (root: HTMLElement) => root.querySelector<HTMLElement>('[data-asked="ChangedFiles"]')!;
const leftIn = (root: HTMLElement) => root.querySelector('[data-files-left]')!.getAttribute('data-files-left');

/** The same story in a 360 px column, where nothing scrolls sideways and nothing of the frame is cut. */
const inColumn = (story: Story) =>
  ({
    ...story,
    args: { ...story.args, width: 360 },
    play: async (context) => {
      await story.play?.(context);
      await fits(context.canvasElement);
      await holds(context.canvasElement.querySelector<HTMLElement>('[data-gate]')!);
    },
  }) satisfies Story;

/** One modified picture, its before against its after: one answer, no strip, and no Accept all. */
export const One: Story = {
  play: async ({ canvasElement }) => {
    await compared(canvasElement);
    const section = within(sectionOf(canvasElement));
    await expect(leftIn(canvasElement)).toBe('1');
    await expect(section.getByRole('radio', { name: 'Accept' })).toBeEnabled();
    await expect(section.queryByRole('button', { name: 'Accept all' })).toBeNull();
    const wide = section.getByRole('link', { name: 'Open wide' });
    await expect(wide).toHaveAttribute('href', `/runs/r-1?view=${encodeURIComponent(`.gate/design/${OWED.home.path}`)}`);
    await expect(wide).toHaveAttribute('target', '_blank');
    await expect(canvasElement.querySelector('[data-gate-waits]')).toHaveTextContent('Files left: 1');
    await expect(canvasElement.querySelector('[data-gate-section="decide"]')).toBeNull();
  },
};
export const OneNarrow = inColumn(One);

/** Many: the strip under the frame, and Accept all at the end of the heading's row, which goes under it in the column. */
export const Many: Story = {
  args: { files: owed(OWED.home, OWED.runs, OWED.phone, OWED.added, OWED.removed) },
  play: async ({ canvasElement }) => {
    await compared(canvasElement);
    await waitFor(() => expect(canvasElement.querySelectorAll('[data-plate] img').length).toBeGreaterThan(2));
    await expect(leftIn(canvasElement)).toBe('5');
    await expect(gateIn(canvasElement).getByRole('button', { name: 'Accept all' })).toBeEnabled();
  },
};
export const ManyNarrow = inColumn(Many);

/** A removed picture: the picture that goes, said as removed, with nothing to compare. */
export const Removed: Story = {
  args: { files: owed(OWED.removed) },
  play: async ({ canvasElement }) => {
    const section = sectionOf(canvasElement);
    await waitFor(() => expect(lineOf(canvasElement)).toHaveTextContent('1440 × 900'));
    await expect(within(section).getByText('Removed')).toBeVisible();
    await expect(section.querySelector('[data-pair-state]')).toBeNull();
  },
};
export const RemovedNarrow = inColumn(Removed);

/** Files that are no picture: a text in the frame, and one with no preview as a chip that opens it, with its own answers. */
export const NoPicture: Story = {
  args: { files: owed(OWED.text, OWED.font) },
  play: async ({ canvasElement }) => {
    const section = within(sectionOf(canvasElement));
    await waitFor(() => expect(section.getByText(/corner: cut/)).toBeVisible());
    await expect(section.getByRole('link', { name: OWED.font.path })).toHaveAttribute('target', '_blank');
    await expect(section.getAllByRole('radio', { name: 'Accept' })).toHaveLength(2);
  },
};
export const NoPictureNarrow = inColumn(NoPicture);

/** A viewer who does not hold the gate's role: the files and who holds it, and nothing to answer or press. */
export const NotYours: Story = {
  args: { files: owed(OWED.home, OWED.font), role: { name: 'signer', holders: [user('owner')] }, viewer: 'kim' },
  play: async ({ canvasElement }) => {
    await compared(canvasElement);
    const gate = gateIn(canvasElement);
    await expect(canvasElement.querySelector('[data-gate-holder]')).toHaveTextContent('owner');
    await expect(canvasElement.querySelector('[data-file-answer], [data-gate-press], [data-send-back], [data-accept-all]')).toBeNull();
    await expect(gate.getByRole('link', { name: OWED.font.path })).toBeVisible();
    await expect(gate.getByRole('link', { name: 'Open wide' })).toBeVisible();
  },
};
export const NotYoursNarrow = inColumn(NotYours);
