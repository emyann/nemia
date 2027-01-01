import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, within } from 'storybook/test';
import { CLOSEOUT_PREVIEW, SAMPLE_REFUSED } from '../../../.storybook/fixtures/views';
import type { PreviewSample } from '@/lib/useViewPreview';
import { jsonRead } from '@/lib/api/viewJson';
import { SampleBox } from './SampleBox';

/** What the sample starts as. */
type Args = Pick<PreviewSample, 'text' | 'trouble' | 'refusals'>;

/** The sample over a text of its own. */
function Sampled({ text: first, trouble, refusals }: Args) {
  const [text, onText] = useState(first);
  return (
    <div style={{ maxWidth: 420 }}>
      <SampleBox
        at="view"
        sample={{ under: 'view', text, onText, trouble, refusals, output: CLOSEOUT_PREVIEW.drawn?.plain.data.output ?? null }}
      />
    </div>
  );
}

/** The output a form's views are filled with, a story a state. */
const meta: Meta<Args> = {
  title: 'Factory/SampleBox',
  args: { text: null, trouble: null, refusals: [] },
  render: (args) => <Sampled {...args} />,
};
export default meta;

type Story = StoryObj<Args>;

/** Made by Nemia: Edit opens it on the values drawn, and Reset goes back, the focus staying on the press. */
export const Made: Story = {
  play: async ({ canvasElement }) => {
    const sample = within(canvasElement);
    await userEvent.click(sample.getByRole('button', { name: 'Edit sample' }));
    const typed = sample.getByRole<HTMLTextAreaElement>('textbox', { name: 'Sample' });
    await expect(jsonRead(typed.value)).toEqual({ value: { notes: 'Sample notes', files: ['Sample files'] } });
    await userEvent.click(sample.getByRole('button', { name: 'Reset sample' }));
    await expect(sample.queryByRole('textbox')).toBeNull();
    await expect(sample.getByRole('button', { name: 'Edit sample' })).toHaveFocus();
  },
};

/** A person's own, which the schema does not take: what the preview refuses, under it. */
export const Refused: Story = { args: { text: '{ "notes": 3 }', refusals: SAMPLE_REFUSED.refusals } };

/** A text that is no JSON: where it stops reading. */
export const NotJson: Story = {
  args: { text: '{\n  "notes": yes\n}', trouble: 'Not JSON: line 2, column 12.' },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole('textbox', { name: 'Sample' })).toHaveAccessibleDescription(/line 2, column 12/);
  },
};
