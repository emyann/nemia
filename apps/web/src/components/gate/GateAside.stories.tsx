import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor } from 'storybook/test';
import { forgetSent, gateHandlers, gateSent } from '../../../.storybook/fixtures/gate';
import { KEEP } from 'ui/stories/questions';
import { settled } from 'ui/stories/play';
import { optionIn } from 'ui/stories/questions';
import { fits, WholePage, type PageArgs } from '../../../.storybook/stepWhole';

/** A gate beside a step's page: what it asks, each leading to where it is answered, and the one press that sends it all. */
const meta: Meta<PageArgs> = {
  title: 'Run/GateAside',
  args: { place: 'gate', width: 1152, viewer: 'owner' },
  parameters: { at: '/runs/r-1/steps/design' },
  render: (args) => <WholePage {...args} />,
};
export default meta;

type Story = StoryObj<typeof meta>;

/** Its question answered in the main view and sent by the one press beside it, whichever chip is shown by then: the gate is approved. */
export const AnsweredThere: Story = {
  args: { place: 'gate' },
  tags: ['network'],
  parameters: { at: '/runs/r-1/steps/design', msw: { handlers: gateHandlers() } },
  beforeEach: forgetSent,
  play: async ({ canvas, canvasElement, userEvent }) => {
    const press = canvasElement.querySelectorAll<HTMLButtonElement>('[data-gate-press]');
    await expect(press, 'one press on the page').toHaveLength(1);
    await expect(press[0]?.closest('[data-step-aside]')).not.toBeNull();
    await userEvent.click(canvas.getByRole('link', { name: /Questions/ }));
    await waitFor(() => expect(canvasElement.querySelector('[data-step-main] [data-option]')).not.toBeNull());
    await userEvent.click(optionIn(canvasElement, 'Everything'));
    await expect(gateSent.approve, 'a press on an option sends nothing').toBeNull();
    await userEvent.click(canvas.getByRole('radio', { name: 'spec' }));
    await waitFor(() => expect(canvasElement.querySelector('[data-option]')).toBeNull());
    await userEvent.click(press[0]);
    await waitFor(() => expect(gateSent.approve).toMatchObject({ answers: [{ question: KEEP.title, chose: ['Everything'] }] }));
    await settled(canvasElement);
  },
};

/** The same gate, seen by a person who does not hold its role: who does is said, and no press is drawn. */
export const NotYoursToApprove: Story = {
  args: { place: 'held', viewer: 'kim' },
  parameters: { at: '/runs/r-1/steps/design' },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-gate-press]')).toBeNull();
    await expect(canvasElement.querySelector('[data-step-aside]')).toHaveTextContent('signer');
    await fits(canvasElement);
  },
};
