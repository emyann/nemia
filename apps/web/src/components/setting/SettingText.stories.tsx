import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor } from 'storybook/test';
import { settingsAnswers, type Sent } from '../../../.storybook/fixtures/factorySettings';
import { settled } from '../../../.storybook/play';
import { change, fits, opened, pressed, row, typed, valueSaid, type RowArgs } from '../../../.storybook/settingRow';

/** What the stand-in api was sent, newest last; each story empties it as it starts. */
const sent: Sent[] = [];

/** A setting that is a text, short or of several lines, edited in its row: at rest, changed, refused by the api and saved. */
const meta: Meta<RowArgs> = {
  title: 'Factory/Setting text',
  tags: ['network'],
  args: { name: 'courier' },
  parameters: { msw: settingsAnswers(sent) },
  beforeEach: () => {
    sent.length = 0;
  },
  render: row,
};
export default meta;
type Story = StoryObj<typeof meta>;

/** A short text, opened at rest: its field holds the value in use, and Save is off. */
export const Short: Story = {
  args: { name: 'courier' },
  play: async ({ canvasElement, userEvent }) => {
    const body = await opened(userEvent, canvasElement);
    await expect(body.getByRole('textbox')).toHaveValue('van');
    await expect(body.getByRole('button', { name: 'Save' })).toBeDisabled();
    await expect(change(canvasElement)).toEqual([]);
    await settled(canvasElement);
  },
};

/** A short text changed: the old value and the new one stand over Save, and nothing is sent. */
export const ShortEdited: Story = {
  args: { name: 'courier' },
  play: async ({ canvasElement, userEvent }) => {
    const body = await typed(userEvent, canvasElement, 'bike');
    await expect(change(canvasElement)).toEqual(['van', 'bike']);
    await expect(body.getByRole('button', { name: 'Save' })).toBeEnabled();
    await expect(sent).toEqual([]);
    await settled(canvasElement);
  },
};

/** A short text refused: the api's words beside the field, the draft kept. */
export const ShortRefused: Story = {
  args: { name: 'courier' },
  parameters: { msw: settingsAnswers(sent, undefined, { refuses: 'courier takes another value: ask the foreman.' }) },
  play: async ({ canvasElement, userEvent }) => {
    const body = await typed(userEvent, canvasElement, 'bike');
    await userEvent.click(body.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(canvasElement).toHaveTextContent('courier takes another value: ask the foreman.'));
    await expect(change(canvasElement)).toEqual(['van', 'bike']);
    await expect(sent).toHaveLength(1);
    await settled(canvasElement);
  },
};

/** A short text saved: that setting alone is sent, at the version read, and the row holds the new value and names the proposal. */
export const ShortSaved: Story = {
  args: { name: 'courier' },
  play: async ({ canvasElement, userEvent }) => {
    await typed(userEvent, canvasElement, 'bike');
    await pressed(userEvent, canvasElement, 'saved');
    await expect(sent).toEqual([{ settings: { courier: 'bike' }, at: 'factory-1' }, 'approve']);
    await expect(valueSaid(canvasElement)).toBe('bike');
    await expect(canvasElement.querySelector('[data-setting-outcome]')).toHaveFocus();
    await settled(canvasElement);
  },
};

/** A text of several lines, opened at rest: its field holds the value in use, and Save is off. */
export const Long: Story = {
  args: { name: 'notes' },
  play: async ({ canvasElement, userEvent }) => {
    const body = await opened(userEvent, canvasElement);
    await expect(body.getByRole('textbox').tagName).toBe('TEXTAREA');
    await expect(body.getByRole('button', { name: 'Save' })).toBeDisabled();
    await expect(change(canvasElement)).toEqual([]);
    await settled(canvasElement);
  },
};

/** A text of several lines changed: the old value and the new one stand over Save, and nothing is sent. */
export const LongEdited: Story = {
  args: { name: 'notes' },
  play: async ({ canvasElement, userEvent }) => {
    const body = await typed(userEvent, canvasElement, 'Open both doors.');
    await expect(change(canvasElement)).toEqual([expect.stringContaining('north door'), 'Open both doors.']);
    await expect(body.getByRole('button', { name: 'Save' })).toBeEnabled();
    await expect(sent).toEqual([]);
    await settled(canvasElement);
  },
};

/** A text of several lines refused: the api's words beside the field, the draft kept. */
export const LongRefused: Story = {
  args: { name: 'notes' },
  parameters: { msw: settingsAnswers(sent, undefined, { refuses: 'notes takes another value: ask the foreman.' }) },
  play: async ({ canvasElement, userEvent }) => {
    const body = await typed(userEvent, canvasElement, 'Open both doors.');
    await userEvent.click(body.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(canvasElement).toHaveTextContent('notes takes another value: ask the foreman.'));
    await expect(change(canvasElement)).toEqual([expect.stringContaining('north door'), 'Open both doors.']);
    await expect(sent).toHaveLength(1);
    await settled(canvasElement);
  },
};

/** A text of several lines saved: it alone is sent, and the row holds the new value beside its cut default and names the proposal. */
export const LongSaved: Story = {
  args: { name: 'notes' },
  play: async ({ canvasElement, userEvent }) => {
    await typed(userEvent, canvasElement, 'Open both doors.');
    await pressed(userEvent, canvasElement, 'saved');
    await expect(sent).toEqual([{ settings: { notes: 'Open both doors.' }, at: 'factory-1' }, 'approve']);
    await expect(valueSaid(canvasElement)).toBe('Open both doors.');
    await expect(canvasElement.querySelector('[data-setting-value]')!.clientWidth, 'the value has room').toBeGreaterThan(100);
    await fits(canvasElement);
    await expect(canvasElement.querySelector('[data-setting-outcome]')).toHaveFocus();
    await settled(canvasElement);
  },
};
