import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { Count, Note, Pane } from './Pane';
import { StepGround } from '../../../../.storybook/fixtures/stepPage';

/** A part of a step's tab: a small heading over one short line and its content. */
const meta: Meta<typeof Pane> = {
  title: 'Pages/StepPage/Pane',
  component: Pane,
  args: { title: 'Skills', note: "The skills this step's own file adds." },
  render: (args) => (
    <StepGround width={480}>
      <Pane {...args}>
        <Note>
          Eight skills <Count n={8} />
        </Note>
      </Pane>
    </StepGround>
  ),
};
export default meta;

type Story = StoryObj<typeof Pane>;

/** The heading is an h2 and the count sits in its hairline box. */
export const Titled: Story = {
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByRole('heading', { level: 2, name: 'Skills' });
    await expect(canvasElement.querySelector('[data-count]')?.textContent).toBe('8');
  },
};
