import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor } from 'storybook/test';
import { settingsAnswers, type Sent } from '../../../.storybook/fixtures/factorySettings';
import { settled } from '../../../.storybook/play';
import { change, opened, pressed, row, typed, valueSaid, type RowArgs } from '../../../.storybook/settingRow';

/** What the stand-in api was sent, newest last; each story empties it as it starts. */
const sent: Sent[] = [];

/** A setting that is on or off, and one that is a number, edited in its row: at rest, changed, refused by the api and saved. */
const meta: Meta<RowArgs> = {
  title: 'Factory/Setting switch and number',
  tags: ['network'],
  args: { name: 'dust' },
  parameters: { msw: settingsAnswers(sent) },
  beforeEach: () => {
    sent.length = 0;
  },
  render: row,
};
export default meta;
type Story = StoryObj<typeof meta>;

/** A switch, opened at rest: its field holds the value in use, and Save is off. */
export const Switch: Story = {
  args: { name: 'dust' },
  play: async ({ canvasElement, userEvent }) => {
    const body = await opened(userEvent, canvasElement);
    await expect(body.getByRole('switch')).not.toBeChecked();
    await expect(body.getByRole('button', { name: 'Save' })).toBeDisabled();
    await expect(change(canvasElement)).toEqual([]);
    await settled(canvasElement);
  },
};

/** A switch changed: the old value and the new one stand over Save, and nothing is sent. */
export const SwitchEdited: Story = {
  args: { name: 'dust' },
  play: async ({ canvasElement, userEvent }) => {
    const body = await opened(userEvent, canvasElement);
    await userEvent.click(body.getByText('dust'));
    await expect(change(canvasElement)).toEqual(['false', 'true']);
    await expect(body.getByRole('button', { name: 'Save' })).toBeEnabled();
    await expect(sent).toEqual([]);
    await settled(canvasElement);
  },
};

/** A switch refused: the api's words beside the field, the draft kept. */
export const SwitchRefused: Story = {
  args: { name: 'dust' },
  parameters: { msw: settingsAnswers(sent, undefined, { refuses: 'dust takes another value: ask the foreman.' }) },
  play: async ({ canvasElement, userEvent }) => {
    const body = await opened(userEvent, canvasElement);
    await userEvent.click(body.getByText('dust'));
    await userEvent.click(body.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(canvasElement).toHaveTextContent('dust takes another value: ask the foreman.'));
    await expect(change(canvasElement)).toEqual(['false', 'true']);
    await expect(sent).toHaveLength(1);
    await settled(canvasElement);
  },
};

/** A switch saved: that setting alone is sent, at the version read, and the row holds the new value and names the proposal. */
export const SwitchSaved: Story = {
  args: { name: 'dust' },
  play: async ({ canvasElement, userEvent }) => {
    const body = await opened(userEvent, canvasElement);
    await userEvent.click(body.getByText('dust'));
    await pressed(userEvent, canvasElement, 'saved');
    await expect(sent).toEqual([{ settings: { dust: true }, at: 'factory-1' }, 'approve']);
    await expect(valueSaid(canvasElement)).toBe('true');
    await expect(canvasElement.querySelector('[data-setting-outcome]')).toHaveFocus();
    await settled(canvasElement);
  },
};

/** A number, opened at rest: its field holds the value in use, and Save is off. */
export const Number: Story = {
  args: { name: 'heat' },
  play: async ({ canvasElement, userEvent }) => {
    const body = await opened(userEvent, canvasElement);
    await expect(body.getByRole('textbox')).toHaveValue('5');
    await expect(body.getByRole('button', { name: 'Save' })).toBeDisabled();
    await expect(change(canvasElement)).toEqual([]);
    await settled(canvasElement);
  },
};

/** A number changed: the old value and the new one stand over Save, and nothing is sent. */
export const NumberEdited: Story = {
  args: { name: 'heat' },
  play: async ({ canvasElement, userEvent }) => {
    const body = await typed(userEvent, canvasElement, '7.12345');
    await expect(change(canvasElement)).toEqual(['5', '7.12345']);
    await expect(body.getByRole('button', { name: 'Save' })).toBeEnabled();
    await expect(sent).toEqual([]);
    await settled(canvasElement);
  },
};

/** A number refused: the api's words beside the field, the draft kept. */
export const NumberRefused: Story = {
  args: { name: 'heat' },
  parameters: { msw: settingsAnswers(sent, undefined, { refuses: 'heat takes another value: ask the foreman.' }) },
  play: async ({ canvasElement, userEvent }) => {
    const body = await typed(userEvent, canvasElement, '7.12345');
    await userEvent.click(body.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(canvasElement).toHaveTextContent('heat takes another value: ask the foreman.'));
    await expect(change(canvasElement)).toEqual(['5', '7.12345']);
    await expect(sent).toHaveLength(1);
    await settled(canvasElement);
  },
};

/** A number saved: that setting alone is sent, at the version read, and the row holds the new value and names the proposal. */
export const NumberSaved: Story = {
  args: { name: 'heat' },
  play: async ({ canvasElement, userEvent }) => {
    await typed(userEvent, canvasElement, '7.12345');
    await pressed(userEvent, canvasElement, 'saved');
    await expect(sent).toEqual([{ settings: { heat: 7.12345 }, at: 'factory-1' }, 'approve']);
    await expect(valueSaid(canvasElement)).toBe('7.12345');
    await expect(canvasElement.querySelector('[data-setting-outcome]')).toHaveFocus();
    await settled(canvasElement);
  },
};
