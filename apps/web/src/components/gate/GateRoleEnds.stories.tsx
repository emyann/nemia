import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, userEvent, waitFor, within } from 'storybook/test';
import {
  binds,
  namedOn as named,
  openHandOn as open,
  puts,
  roleHandlers,
  RoleLine,
  type RoleArgs,
  suggestionsShut,
  user,
} from '../../../.storybook/gateRole';
import { phone } from 'ui/stories/phone';
import { settled } from 'ui/stories/play';

/** Hand on with an end: after a length, or at a time typed in the plate. The form's other states are `Run/GateRoleHandOn`'s. */
const meta: Meta<typeof RoleLine> = {
  title: 'Run/GateRoleEnds',
  component: RoleLine,
  tags: ['network', 'overlay'],
  args: { holders: [user('owner'), user('kim')], viewer: 'owner', width: 640, tall: true },
  parameters: { msw: roleHandlers(['kim', 'lee', 'sam']) },
  beforeEach: binds([user('kim')]),
};
export default meta;

type Story = StoryObj<RoleArgs>;

/** Picks `choice` in the select `label` of the plate. */
const picks = async (plate: HTMLElement, label: RegExp, choice: string) => {
  await userEvent.click(within(plate).getByRole('button', { name: label }));
  await userEvent.click(await screen.findByRole('option', { name: choice }));
  await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
};

/** Handed on for a length: what is put carries the end, eight hours from the press, and the line says it. */
export const After: Story = {
  play: async ({ canvasElement }) => {
    const plate = await open();
    await userEvent.type(within(plate).getByRole('combobox', { name: 'User' }), 'sam');
    await suggestionsShut();
    await picks(plate, /Ends/, 'After');
    await userEvent.click(within(plate).getByRole('button', { name: 'Hand on' }));
    await waitFor(() => expect(plate).not.toBeInTheDocument());
    const [put] = puts as { subjects: { name: string; expiresAt?: string }[] }[];
    const [kim, sam] = put?.subjects ?? [];
    await expect(kim).toEqual(user('kim'));
    const hours = (Date.parse(sam?.expiresAt ?? '') - Date.now()) / 3_600_000;
    await expect(hours).toBeGreaterThan(7.9);
    await expect(hours).toBeLessThanOrEqual(8);
    await waitFor(() => expect(named(canvasElement)[2]).toMatch(/^sam until /));
    await settled(canvasElement);
  },
};

/** Ends at a time, typed in the plate, which stays: Hand on waits until it is whole and ahead, and what is put carries it. */
export const At: Story = {
  play: async () => {
    const plate = await open();
    await userEvent.type(within(plate).getByRole('combobox', { name: 'User' }), 'sam');
    await suggestionsShut();
    await picks(plate, /Ends/, 'At');
    const time = await within(plate).findByLabelText('Time');
    const send = within(plate).getByRole('button', { name: 'Hand on' });
    await expect(send).toBeDisabled();
    await userEvent.type(time, '2026-01-02T18:00');
    await expect(within(plate).getByRole('status')).toHaveTextContent('passed');
    await expect(send).toBeDisabled();
    await userEvent.clear(time);
    await userEvent.type(time, '2030-12-31T18:00');
    await expect(send).toBeEnabled();
    await expect(plate).toBeInTheDocument();
  },
};

/** The same in a phone's window: nothing in the plate is cut. */
export const AtNarrow: Story = {
  args: { width: 360 },
  beforeEach: phone,
  play: async () => {
    const plate = await open();
    await picks(plate, /Ends/, 'At');
    await within(plate).findByLabelText('Time');
    const body = plate.querySelector<HTMLElement>('[data-slot="grow-surface-body"]')!;
    await expect(body.scrollWidth).toBe(body.clientWidth);
  },
};
