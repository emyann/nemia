import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor, within } from 'storybook/test';
import { settled } from 'ui/stories/play';
import { EditGround, editAnswers, PLACE, PROBLEMS, typeInto, type Sent } from '../../../.storybook/fixtures/stepEdit';
import { WorkflowStepEdit } from './WorkflowStepEdit';

/** What the stand-in api was sent, newest last; the story empties it as it starts. */
const sent: Sent[] = [];

/** The page that edits a step's file, where a problem of Nemia's check carries the word to write. */
const meta: Meta<typeof WorkflowStepEdit> = {
  title: 'Pages/WorkflowStepEdit fix',
  component: WorkflowStepEdit,
  tags: ['network'],
  args: { from: 'user', workflow: 'build', step: 'review', place: PLACE },
  parameters: { msw: editAnswers(sent) },
  beforeEach: () => {
    sent.length = 0;
  },
  render: (args) => (
    <EditGround from="user" width={1100}>
      <WorkflowStepEdit {...args} />
    </EditGround>
  ),
};
export default meta;
type Story = StoryObj<typeof meta>;

/** A press on a problem's fix: the word is written in the text, the check is asked once more, and the editor has the focus. */
export const Fixed: Story = {
  play: async ({ canvasElement, userEvent }) => {
    await typeInto(canvasElement, PROBLEMS);
    const problems = () => canvasElement.querySelectorAll('[data-problem]:not([data-leaving])').length;
    const press = await within(canvasElement).findByRole('button', { name: 'Write medium' }, { timeout: 8000 });
    await waitFor(() => expect(press).toBeEnabled());
    const asked = sent.length;
    await userEvent.click(press);
    await waitFor(() => expect(problems()).toBe(2));
    await expect(sent.length).toBe(asked + 1);
    await expect(sent.at(-1)).toMatchObject({ dry: true, review: PROBLEMS.replace('medum', 'medium') });
    await expect(canvasElement.querySelector('.cm-content')).toHaveTextContent('effort: medium');
    await expect(canvasElement.querySelector('.cm-content')).toHaveFocus();
    await settled(canvasElement);
  },
};
