import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, userEvent, waitFor, within } from 'storybook/test';
import { page } from 'vitest/browser';
import {
  binds,
  handOnPress as press,
  namedOn as named,
  openHandOn as open,
  puts,
  roleHandlers,
  RoleLine,
  type RoleArgs,
  suggestionsShut,
  user,
} from '../../../.storybook/gateRole';
import { holding } from 'ui/stories/held';
import { phone } from 'ui/stories/phone';
import { settled } from 'ui/stories/play';

/**
 * What Hand on opens at a gate that names a role: the plate grown out of the press, with who the role was handed to, each with Take back,
 * and the user to hand it to. Pictured under reduced motion, so each is drawn at rest; Storybook shows the plate grow and shrink back, and
 * a name come and go, once.
 */
const meta: Meta<typeof RoleLine> = {
  title: 'Run/GateRoleHandOn',
  component: RoleLine,
  tags: ['network', 'overlay'],
  args: { holders: [user('owner'), user('kim')], viewer: 'owner', width: 640, room: 480 },
  parameters: { msw: roleHandlers(['kim', 'lee', 'sam']) },
  beforeEach: binds([user('kim')]),
};
export default meta;

type Story = StoryObj<RoleArgs>;

/**
 * Grown: whom the role was handed to, and the field for another; Hand on waits for a name. Escape folds it, and so does Cancel, which
 * writes nothing: the focus is back on its press.
 */
export const Grown: Story = {
  play: async () => {
    const plate = await open();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(plate).not.toBeInTheDocument());
    await expect(press()).toHaveFocus();
    const second = await open();
    await userEvent.click(within(second).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(second).not.toBeInTheDocument());
    await expect(press()).toHaveFocus();
    await expect(puts).toEqual([]);
    const again = await open();
    await expect(within(again).getByRole('button', { name: 'Hand on' })).toBeDisabled();
    await expect(within(again).getByRole('link', { name: 'Roles' })).toHaveAttribute('href', '/factories/nemia/roles');
  },
};

/** In a phone's window: the plate keeps inside it, and nothing in it is cut. */
export const GrownNarrow: Story = {
  args: { width: 360 },
  beforeEach: phone,
  play: async () => {
    const plate = await open();
    const box = plate.getBoundingClientRect();
    await expect(box.left).toBeGreaterThanOrEqual(0);
    await expect(box.right).toBeLessThanOrEqual(window.innerWidth);
    const body = plate.querySelector<HTMLElement>('[data-grown-screen]')!;
    await expect(body.scrollWidth).toBe(body.clientWidth);
  },
};

/** In a very wide window: the plate keeps its width, beside its press. */
export const GrownWide: Story = {
  args: { width: 2400 },
  beforeEach: async () => {
    const { innerWidth, innerHeight } = window;
    await page.viewport(2560, 1200);
    return async () => {
      await page.viewport(innerWidth, innerHeight);
    };
  },
  play: async () => {
    await open();
  },
};

/** The users who do not hold it are suggested; one picked fills the field and the form stays. */
export const Picked: Story = {
  play: async () => {
    const plate = await open();
    await userEvent.type(within(plate).getByRole('combobox', { name: 'User' }), 'e');
    await expect((await screen.findAllByRole('option')).map((one) => one.textContent)).toEqual(['lee']);
    await userEvent.click(screen.getByRole('option', { name: 'lee' }));
    await expect(within(plate).getByRole('combobox', { name: 'User' })).toHaveValue('lee');
    await suggestionsShut();
    await expect(plate).toBeInTheDocument();
    await expect(within(plate).getByRole('button', { name: 'Hand on' })).toBeEnabled();
  },
};

/** Handed on: the binding is put with the user beside the one it names, the plate folds, the line names them, and the focus is back. */
export const HandedOn: Story = {
  play: async ({ canvasElement }) => {
    const plate = await open();
    await userEvent.type(within(plate).getByRole('combobox', { name: 'User' }), 'sam');
    await suggestionsShut();
    await userEvent.click(within(plate).getByRole('button', { name: 'Hand on' }));
    await waitFor(() => expect(plate).not.toBeInTheDocument());
    await expect(puts).toEqual([{ roleRef: { kind: 'Role', name: 'signer' }, subjects: [user('kim'), user('sam')] }]);
    await waitFor(() => expect(named(canvasElement)).toEqual(['owner', 'kim', 'sam']));
    await expect(press()).toHaveFocus();
    await settled(canvasElement);
  },
};

/** The reads after a write, which the story below holds. */
const reading = holding();

/** Taken back: the binding is put without the user and the form stays, their row gone; the focus is the form's, its suggestions shut. */
export const TakenBack: Story = {
  args: { holders: [user('owner'), user('kim'), user('sam')] },
  parameters: { msw: roleHandlers(['kim', 'lee', 'sam'], undefined, reading.wait) },
  beforeEach: () => {
    binds([user('owner'), user('kim'), user('sam')])();
    return reading.beforeEach();
  },
  play: async ({ canvasElement }) => {
    const plate = await open();
    await userEvent.click(within(plate).getByRole('button', { name: 'Take back from kim' }));
    await reading.reached();
    await expect(within(plate).getByRole('button', { name: 'Cancel' }), 'off while the write is out').toBeDisabled();
    await waitFor(() => expect(plate.querySelector('[data-hand-on-holder="kim"]')).toBeNull());
    reading.letGo();
    await waitFor(() => expect(within(plate).getByRole('button', { name: 'Take back from sam' })).toBeEnabled());
    await expect(within(plate).getByRole('button', { name: 'Cancel' })).toBeEnabled();
    await expect(puts).toEqual([{ roleRef: { kind: 'Role', name: 'signer' }, subjects: [user('owner'), user('sam')] }]);
    await waitFor(() => expect(named(canvasElement)).toEqual(['owner', 'sam']));
    await expect(plate.querySelector('[data-hand-on]'), 'the keyboard stays in the form').toHaveFocus();
    await expect(screen.queryByRole('listbox')).toBeNull();
  },
};

/** A holder who takes it from themselves: the plate folds, and Hand on goes with it. */
export const LeftIt: Story = {
  args: { viewer: 'kim' },
  play: async ({ canvasElement }) => {
    const plate = await open();
    await userEvent.click(within(plate).getByRole('button', { name: 'Take back from kim' }));
    await waitFor(() => expect(plate).not.toBeInTheDocument());
    await waitFor(() => expect(within(canvasElement).queryByRole('button')).toBeNull());
    await expect(canvasElement.querySelector('[data-gate-role]')).toHaveFocus();
    await settled(canvasElement);
  },
};

/**
 * Refused: the form stays with what was typed, and says the api's words, its whole frame on the ground. At rest, with the pointer away from
 * Hand on, the tab is an outline: one filled action.
 */
export const Refused: Story = {
  args: { room: 600 },
  parameters: {
    msw: roleHandlers(['kim', 'sam'], 'your roles do not let you write rolebindings/signer: ask who holds signer to hand it on.'),
  },
  play: async () => {
    const plate = await open();
    await userEvent.type(within(plate).getByRole('combobox', { name: 'User' }), 'sam');
    await suggestionsShut();
    await userEvent.click(within(plate).getByRole('button', { name: 'Hand on' }));
    await waitFor(() => expect(plate.querySelector('[data-refused]')).toHaveTextContent('ask who holds signer'));
    await expect(within(plate).getByRole('combobox', { name: 'User' })).toHaveValue('sam');
    await suggestionsShut();
    await userEvent.unhover(within(plate).getByRole('button', { name: 'Hand on' }));
    const tab = getComputedStyle(plate.querySelector('[data-tab-plate]')!);
    await waitFor(() => expect(tab.fill).not.toBe(tab.color));
    await expect(plate.getBoundingClientRect().bottom).toBeLessThan(
      document.querySelector('[data-role-room]')!.getBoundingClientRect().bottom,
    );
  },
};

/** The same in a phone's window. */
export const RefusedNarrow: Story = { ...Refused, args: { width: 360, room: 600 }, beforeEach: phone };
