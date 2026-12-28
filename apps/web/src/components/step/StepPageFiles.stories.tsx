import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor } from 'storybook/test';
import { compared } from 'ui/stories/filesFrame';
import { goneHandler } from '../../../.storybook/fixtures/gate';
import { OWED } from 'ui/stories/asked';
import { settled } from 'ui/stories/play';
import { fits, stepAt, viewDrawn, WholePage, type PageArgs } from '../../../.storybook/stepWhole';

/** A step's own page once its gate of files was answered: each file with its answer, compared as it was at the gate, nothing to press. */
const meta: Meta<PageArgs> = {
  title: 'Run/StepPageFiles',
  parameters: { at: stepAt('design') },
  args: { place: 'filesAccepted', width: 1152, viewer: 'owner' },
  render: (args) => <WholePage {...args} />,
};
export default meta;

type Story = StoryObj<typeof meta>;

/** A command past its gate of files, which hands out nothing: it opens on what was accepted, the approval beside it. */
export const Answered: Story = {
  args: { place: 'published' },
  parameters: { at: stepAt('publish') },
  play: async ({ canvas, canvasElement }) => {
    await expect(viewDrawn(canvasElement)).toBe('gate');
    await compared(canvasElement);
    await expect(canvasElement.querySelector('[data-answered="accept"]')).toHaveTextContent('operator');
    await expect(canvas.getByRole('link', { name: 'Changed files' })).toBeVisible();
    await expect(canvasElement.querySelector('[data-gate-press]')).toBeNull();
    await fits(canvasElement);
  },
};

/** The same in a phone's column. */
export const AnsweredNarrow: Story = { ...Answered, args: { place: 'published', width: 360 } };

/** A step that handed something out opens on that, and the link beside its approval leads to the files. */
export const ByLink: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await expect(viewDrawn(canvasElement)).toBe('out:root');
    await userEvent.click(canvas.getByRole('link', { name: 'Changed files' }));
    await waitFor(() => expect(viewDrawn(canvasElement)).toBe('gate'));
    await compared(canvasElement);
    await settled(canvasElement);
    await fits(canvasElement);
  },
};

/** A try sent back from its gate, while the next waits there: its own answers, and what the gate asks now beside them. */
export const EarlierTry: Story = {
  args: { place: 'declinedBefore' },
  parameters: { at: `${stepAt('design')}?chip=gate&try=design%3A1`, msw: [goneHandler] },
  tags: ['network'],
  play: async ({ canvas, canvasElement, userEvent }) => {
    await expect(viewDrawn(canvasElement)).toBe('gate');
    await compared(canvasElement);
    await expect(canvasElement.querySelector('[data-asked="ChangedFiles"]')).toBeNull();
    await userEvent.click(canvas.getByRole('button', { name: `${OWED.runs.path}, declined` }));
    await waitFor(() =>
      expect(canvasElement.querySelector('[data-answered="decline"]')).toHaveTextContent('The action is under the fold.'),
    );
    await compared(canvasElement);
    await expect(canvasElement.querySelector('[data-gate-press]')).not.toBeNull();
    await expect(canvas.getByRole('link', { name: 'Answered files' })).toBeVisible();
    await fits(canvasElement);
  },
};
