import type { Meta, StoryObj } from '@storybook/react-vite';
import { QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { expect, waitFor, within } from 'storybook/test';
import { compared, holds, lineOf } from '../../../.storybook/filesFrame';
import { ANSWERED, gateRun, goneHandler, OWED } from '../../../.storybook/fixtures/gate';
import { clientFor } from '../../../.storybook/fixtures/runPage';
import { NOW } from '../../../.storybook/fixtures/steps';
import { answeredFiles } from '@/lib/gateAnswered';
import { GateFilesAnswered } from './GateFilesAnswered';

/** The section over a client that asks the network for the pictures alone, in a column `width` pixels wide. */
function Drawn({ width }: { width: number }) {
  const [client] = useState(() => clientFor(gateRun({})));
  return (
    <QueryClientProvider client={client}>
      <div data-column className="p-4" style={{ width, maxWidth: '100%' }}>
        <GateFilesAnswered run="r-1" step="design" files={answeredFiles(ANSWERED)} now={NOW} />
      </div>
    </QueryClientProvider>
  );
}

/** The files of a gate once it is answered: each with its answer, compared as they were at the gate, and nothing left to press. */
const meta: Meta<typeof Drawn> = {
  title: 'Run/GateFilesAnswered',
  tags: ['network'],
  parameters: { msw: [goneHandler] },
  args: { width: 1200 },
  render: (args) => <Drawn {...args} />,
};
export default meta;

type Story = StoryObj<typeof Drawn>;

/** The answer under the frame, of the file at `path`. */
const answerOf = (root: HTMLElement, path: string) => root.querySelector<HTMLElement>(`[data-answer-of="${path}"]`)!;

/** What the plate of the file at `path` is called. */
const plate = (root: HTMLElement, path: string, said: string) => within(root).getByRole('button', { name: `${path}, ${said}` });

/**
 * A pair accepted, one declined with words of its own, one accepted whose before is gone, and a file with no preview, declined with the
 * words given for the whole. Each says its answer, who and when; the pair is compared side by side and in turn, and the version that is
 * gone is said in its place.
 */
export const Answered: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await compared(canvasElement);
    await expect(canvas.getByText('2 accepted · 2 declined')).toBeVisible();
    const yes = answerOf(canvasElement, OWED.home.path);
    await expect(yes).toHaveAttribute('data-answered', 'accept');
    await expect(yes).toHaveTextContent(/operator.*\d:\d\d/);
    await expect(yes).not.toHaveTextContent(ANSWERED[0].message);
    const whole = answerOf(canvasElement, OWED.font.path);
    await expect(whole).toHaveAttribute('data-answered', 'decline');
    await expect(whole).toHaveTextContent(ANSWERED[0].message);
    await userEvent.click(canvas.getByRole('radio', { name: 'Side' }));
    await waitFor(() => expect(canvas.getByRole('radio', { name: 'Side' })).toBeChecked());
    await userEvent.click(canvas.getByRole('radio', { name: 'Blink' }));
    await waitFor(() => expect(canvas.getByRole('radio', { name: 'Blink' })).toBeChecked());
    await userEvent.click(canvas.getByRole('radio', { name: 'Wipe' }));
    await userEvent.click(plate(canvasElement, OWED.phone.path, 'accepted'));
    await waitFor(() => expect(canvas.getByText('The before could not be read.')).toBeVisible());
    await userEvent.click(plate(canvasElement, OWED.runs.path, 'declined'));
    await waitFor(() => expect(lineOf(canvasElement)).toHaveTextContent(OWED.runs.path));
    await compared(canvasElement);
    await expect(answerOf(canvasElement, OWED.runs.path)).toHaveTextContent('The action is under the fold.');
    await expect(answerOf(canvasElement, OWED.runs.path)).not.toHaveTextContent(ANSWERED[0].message);
    await expect(canvas.queryByRole('radio', { name: /Accept|Decline/ })).toBeNull();
    await expect(canvasElement.querySelector('[data-file-answer], [data-gate-press], [data-accept-all]')).toBeNull();
    await holds(canvasElement.querySelector<HTMLElement>('[data-column]')!);
  },
};

/** The same in a phone's column: one over the other, a long path wrapped, nothing scrolling sideways. */
export const AnsweredNarrow: Story = {
  args: { width: 360 },
  play: async (context) => {
    await Answered.play?.(context);
    const column = context.canvasElement.querySelector('[data-column]')!;
    await expect(column.scrollWidth).toBeLessThanOrEqual(column.clientWidth);
  },
};

/** A version git no longer has: a sentence in place of the picture, the other version whole, and the answer it got under them. */
export const Gone: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await compared(canvasElement);
    await userEvent.click(plate(canvasElement, OWED.phone.path, 'accepted'));
    await waitFor(() => expect(canvas.getByText('The before could not be read.')).toBeVisible());
    await expect(answerOf(canvasElement, OWED.phone.path)).toHaveTextContent('Accepted');
  },
};
