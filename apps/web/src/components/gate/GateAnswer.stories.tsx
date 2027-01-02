import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor } from 'storybook/test';
import { settled } from 'ui/stories/play';
import { gateRun } from '../../../.storybook/fixtures/gate';
import { GateAnswer } from './GateAnswer';

const ANSWER = 'Keep the closeouts, and drop the transcripts after a week.\n\nA run I pinned keeps everything, whatever its age.';

/** What a person answered the try before with: one line in the gate, whole once opened. */
const meta: Meta<typeof GateAnswer> = {
  title: 'Run/GateAnswer',
  component: GateAnswer,
  args: { step: gateRun({ answered: ANSWER }).steps[0] },
};
export default meta;

/** Opened: the words as they were written, who gave them and on whose word. */
export const Open: StoryObj<typeof GateAnswer> = {
  play: async ({ canvasElement, canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: /Your answer on try 1/ }));
    await waitFor(() => expect(canvasElement.querySelector('[data-your-answer]')?.textContent).toBe(ANSWER));
    await expect(canvasElement.querySelector('[data-decided="relayed"]')).toHaveTextContent("on ann's word");
    await settled(canvasElement);
  },
};
