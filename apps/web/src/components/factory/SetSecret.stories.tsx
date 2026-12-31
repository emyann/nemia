import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, within } from 'storybook/test';
import { FormsFloat } from '@/components/look';
import { NEW_KEY, SetSecretForm } from './SetSecret';
import { buttonsRight } from '../../../.storybook/buttonsRight';

/** The form that sets a key of a Secret, as its dialog holds it: a new one, one replaced, and one refused. */
const meta: Meta<typeof SetSecretForm> = {
  title: 'Factory/SetSecret',
  component: SetSecretForm,
  args: { asked: NEW_KEY, onSet: fn(), onCancel: fn() },
  render: (args) => (
    <div role="dialog" aria-label="Set a secret" className="bg-surface-container p-4" style={{ width: 528, maxWidth: '100%' }}>
      <FormsFloat>
        <SetSecretForm {...args} />
      </FormsFloat>
    </div>
  ),
};
export default meta;
type Story = StoryObj<typeof meta>;

/** A Secret and a key a person names: Set waits for all three, and sends them. */
export const New: Story = {
  play: async ({ canvasElement, args, userEvent }) => {
    const page = within(canvasElement);
    await expect(page.getByRole('button', { name: 'Set' })).toBeDisabled();
    await userEvent.type(page.getByLabelText('Secret'), 'github');
    await userEvent.type(page.getByLabelText('Key'), 'token');
    await userEvent.type(page.getByLabelText('Value'), 'one');
    await expect(page.getByLabelText('Value')).toHaveAttribute('type', 'password');
    await userEvent.click(page.getByRole('button', { name: 'Set' }));
    await expect(args.onSet).toHaveBeenCalledWith('github', 'token', 'one');
    await buttonsRight(page.getByRole('dialog'), ['Cancel', 'Set']);
  },
};

/** A key named by the press that opened it: only its value is asked. */
export const Replacing: Story = {
  args: { asked: { name: 'github', key: 'token', replaces: true } },
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    await expect(page.getByLabelText('Secret')).toHaveAttribute('readonly');
    await expect(page.getByRole('button', { name: 'Replace' })).toBeDisabled();
  },
};

/** The api's refusal above the buttons, at a phone's width. */
export const Refused: Story = {
  args: {
    asked: { name: 'github', key: 'token', replaces: false },
    error: new Error('The value holds ${, which a harness would read as a variable of its own: give one without it.'),
  },
  render: (args) => (
    <div role="dialog" aria-label="Set github/token" className="bg-surface-container p-4" style={{ width: 328 }}>
      <FormsFloat>
        <SetSecretForm {...args} />
      </FormsFloat>
    </div>
  ),
};
