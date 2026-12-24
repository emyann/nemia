import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { FILED, holding, SETTINGS, settingsAnswers, type Sent } from '../../../.storybook/fixtures/factorySettings';
import { settled } from '../../../.storybook/play';
import { change, fits, opened, pressed, row, typed, valueSaid, type RowArgs } from '../../../.storybook/settingRow';

/** What the stand-in api was sent, newest last; each story empties it as it starts. */
const sent: Sent[] = [];

/** One setting edited in its row, a story for what becomes of its draft and its save. */
const meta: Meta<RowArgs> = {
  title: 'Factory/Setting',
  tags: ['network'],
  args: { name: 'heat' },
  parameters: { msw: settingsAnswers(sent) },
  beforeEach: () => {
    sent.length = 0;
  },
  render: row,
};
export default meta;
type Story = StoryObj<typeof meta>;

/** Default pressed: it fills the field, so the old and the new value are read first, and a save then takes the factory's value off. */
export const PutToDefault: Story = {
  play: async ({ canvasElement, userEvent }) => {
    const body = await opened(userEvent, canvasElement);
    await userEvent.click(body.getByRole('button', { name: 'Default' }));
    await expect(change(canvasElement)).toEqual(['5', '3', 'default']);
    await expect(sent).toEqual([]);
    await pressed(userEvent, canvasElement, 'saved');
    await expect(sent[0]).toEqual({ settings: { heat: null }, at: 'factory-1' });
    await expect(canvasElement.querySelector('[data-setting-was]')).toHaveTextContent('at default');
    await settled(canvasElement);
  },
};

/** Changed by somebody else meanwhile: nothing is written, their value is said, the draft is kept, and a second Save replaces it. */
export const ChangedMeanwhile: Story = {
  parameters: { msw: settingsAnswers(sent, holding(SETTINGS, 'heat', 8)) },
  play: async ({ canvasElement, userEvent }) => {
    const body = await typed(userEvent, canvasElement, '7');
    await pressed(userEvent, canvasElement, 'changed');
    await expect(sent, 'nothing is written').toEqual([]);
    await expect(valueSaid(canvasElement)).toBe('8');
    await expect(body.getByRole('textbox')).toHaveValue('7');
    await expect(change(canvasElement)).toEqual(['8', '7']);
    await expect(body.getByRole('button', { name: 'Save' })).toBeEnabled();
    await settled(canvasElement);
  },
};

/** Where somebody else approves: the press says Propose, files, and approves nothing. */
export const Proposes: Story = {
  args: { read: { ...SETTINGS, savesApproved: false } },
  parameters: { msw: settingsAnswers(sent, { ...SETTINGS, savesApproved: false }) },
  play: async ({ canvasElement, userEvent }) => {
    await typed(userEvent, canvasElement, '7');
    await pressed(userEvent, canvasElement, 'proposed', 'Propose');
    await expect(sent).toEqual([{ settings: { heat: 7 }, at: 'factory-1' }]);
    await expect(valueSaid(canvasElement)).toBe('5');
    await settled(canvasElement);
  },
};

/** A value that widens what agents may do: filed and not applied, the row leading to the proposal a person approves. */
export const WidensAccess: Story = {
  parameters: { msw: settingsAnswers(sent, undefined, { widens: true }) },
  play: async ({ canvasElement, userEvent }) => {
    await typed(userEvent, canvasElement, '7');
    await pressed(userEvent, canvasElement, 'widens');
    await expect(sent, 'no approval is sent').toEqual([{ settings: { heat: 7 }, at: 'factory-1' }]);
    await expect(within(canvasElement).getByRole('link', { name: FILED })).toHaveAttribute('href', `/factories/nemia/proposals/${FILED}`);
    await expect(valueSaid(canvasElement)).toBe('5');
    await settled(canvasElement);
  },
};

/** Filed, and its approval refused: the api's words, and the proposal that waits. */
export const ApprovalRefused: Story = {
  parameters: { msw: settingsAnswers(sent, undefined, { approvalRefused: 'The factory changed since: propose it again.' }) },
  play: async ({ canvasElement, userEvent }) => {
    await typed(userEvent, canvasElement, '7');
    await pressed(userEvent, canvasElement, 'unapproved');
    await expect(canvasElement.querySelector('[data-setting-outcome]')).toHaveTextContent('The factory changed since: propose it again.');
    await expect(within(canvasElement).getByRole('link', { name: FILED })).toBeVisible();
    await expect(valueSaid(canvasElement)).toBe('5');
    await settled(canvasElement);
  },
};

/** Closed on a draft and opened again: what was typed is still there, and Discard puts the value in use back. */
export const DraftKept: Story = {
  play: async ({ canvasElement, userEvent }) => {
    await typed(userEvent, canvasElement, '7');
    const line = () => canvasElement.querySelector('[data-setting="heat"] button')!;
    await userEvent.click(line());
    await expect(canvasElement.querySelector('[data-setting-change]')).toBeNull();
    const body = await opened(userEvent, canvasElement);
    await expect(body.getByRole('textbox')).toHaveValue('7');
    await userEvent.click(body.getByRole('button', { name: 'Discard' }));
    await expect(body.getByRole('textbox')).toHaveValue('5');
    await expect(change(canvasElement)).toEqual([]);
    await settled(canvasElement);
  },
};

/** The row at 360 pixels, a long text changed: its name, value and default stack, and nothing runs past the column. */
export const Narrow: Story = {
  args: { name: 'notes', width: 360 },
  play: async ({ canvasElement, userEvent }) => {
    await typed(userEvent, canvasElement, 'Open-both-doors-and-leave-them-open-until-the-last-order-has-left-the-mill.');
    await fits(canvasElement);
    await settled(canvasElement);
  },
};

/** The row at 1800 pixels: its field keeps a width a person reads. */
export const Wide: Story = {
  args: { width: 1800 },
  play: async ({ canvasElement, userEvent }) => {
    await typed(userEvent, canvasElement, '7');
    await fits(canvasElement);
    await settled(canvasElement);
  },
};
