import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { fieldChanges } from 'objects';
import { FieldDiff } from './FieldDiff.tsx';

const [BODY] = fieldChanges(
  'Skill',
  'reading-pictures',
  { body: 'Open every picture.\nSay what each shows.' },
  { body: 'Open every picture.\nSay what each shows.\nName what departs from its target.' },
);

/** One field a definition change touches: its path and counts over its lines, as the proposal's page and a gate both draw it. */
const meta: Meta<typeof FieldDiff> = {
  title: 'Factory/FieldDiff',
  component: FieldDiff,
  args: { field: BODY },
  decorators: [(Story) => <div style={{ width: 520 }}>{Story()}</div>],
};
export default meta;

/** A body grown by a line: the line added in green under the two kept for context. */
export const Grown: StoryObj<typeof FieldDiff> = {
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll('[data-line="added"]').length).toBe(1);
  },
};
