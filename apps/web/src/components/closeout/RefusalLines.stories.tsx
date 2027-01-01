import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { RefusalLines } from './RefusalLines';

/** What was refused of a view or of a sample, a line each. */
const meta: Meta<typeof RefusalLines> = { title: 'Factory/RefusalLines', component: RefusalLines };
export default meta;

/** One led by the key it is about, and one whose words say it all. */
export const Lines: StoryObj<typeof RefusalLines> = {
  args: {
    lines: [
      { about: 'gateView', message: 'No `output:` is declared, so it has no field to place.' },
      { about: null, message: '`/notes` must be string: give it a value its schema takes.' },
    ],
  },
  play: async ({ canvasElement }) => {
    const lines = within(canvasElement).getAllByRole('listitem');
    await expect(lines).toHaveLength(2);
    await expect(lines[0]).toHaveTextContent(/^gateView: No output:/);
    await expect(lines[1]).toHaveTextContent(/^\/notes must be string/);
  },
};
