import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { page } from 'vitest/browser';
import { binds, inHours, RoleLine, type RoleArgs, user } from '../../../.storybook/gateRole';

/**
 * The role a gate names, on a line of the gate's head: who holds it now, and Hand on for a viewer who does. One story a state of the
 * line; what Hand on opens is `Run/GateRoleHandOn`'s.
 */
const meta: Meta<typeof RoleLine> = {
  title: 'Run/GateRole',
  component: RoleLine,
  args: { holders: [user('owner')], viewer: 'owner', width: 640 },
  beforeEach: binds([user('owner')]),
};
export default meta;

type Story = StoryObj<RoleArgs>;

const SEVERAL: RoleArgs['holders'] = [
  user('owner'),
  user('someone-whose-name-is-as-long-as-a-name-can-reasonably-be'),
  { kind: 'Agent', name: 'critic' },
];

/** Nothing of the line is wider than its room. */
const fits = async (root: HTMLElement) => {
  const room = root.querySelector('[data-role-room]')!;
  await expect(room.scrollWidth).toBeLessThanOrEqual(room.clientWidth);
};

/** The owner alone holds it, and looks at it. */
export const OwnerAlone: Story = {
  play: async ({ canvas, canvasElement }) => {
    await expect(canvasElement.querySelector('[data-gate-role]')).toHaveTextContent('signerheld byowner');
    await expect(canvas.getByRole('button', { name: 'Hand on' })).toBeEnabled();
  },
};

/** Several hold it, one by a long name and one an agent, which is said to be one. */
export const Several: Story = { args: { holders: SEVERAL } };

/** The same in a 360 px column: the names wrap, the long one breaks, and Hand on goes under them. */
export const SeveralNarrow: Story = { args: { holders: SEVERAL, width: 360 }, play: ({ canvasElement }) => fits(canvasElement) };

/** The same in a very wide window: the line stays at its start. */
export const SeveralWide: Story = {
  args: { holders: SEVERAL, width: 2400 },
  beforeEach: async () => {
    const { innerWidth, innerHeight } = window;
    await page.viewport(2560, 1200);
    return async () => {
      await page.viewport(innerWidth, innerHeight);
    };
  },
};

/** Two of them until an end, near and on another day, and one whose end has passed since the read, who is named no more. */
const ENDING: RoleArgs['holders'] = [user('owner'), user('kim', inHours(6)), user('sam', inHours(72)), user('lee', inHours(-1))];

/** Each hold that ends says when, in a word and its time, and no Hand on is given to a viewer whose own has. */
export const Ending: Story = {
  args: { holders: ENDING, viewer: 'lee' },
  play: async ({ canvasElement }) => {
    const said = [...canvasElement.querySelectorAll('[data-gate-holder]')].map((one) => one.textContent);
    await expect(said).toHaveLength(3);
    await expect(said[1]).toMatch(/^kim until /);
    await expect(within(canvasElement).queryByRole('button')).toBeNull();
  },
};

/** The same in a 360 px column, before one of them: the names wrap, and Hand on goes under them. */
export const EndingNarrow: Story = {
  args: { holders: ENDING, viewer: 'kim', width: 360 },
  play: ({ canvasElement }) => fits(canvasElement),
};

/** A viewer who does not hold it reads who does, and is given no Hand on. */
export const NotYours: Story = {
  args: { viewer: 'kim' },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).queryByRole('button')).toBeNull();
  },
};

/** Where the read carries no holders, as a list's item, the role alone is said, and there is no Hand on. */
export const RoleAlone: Story = {
  args: { holders: null },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-gate-role]')!.textContent).toBe('signer');
    await expect(within(canvasElement).queryByRole('button')).toBeNull();
  },
};
