import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, within } from 'storybook/test';
import { atRest } from 'ui/stories/play';
import { PendingSwitch } from './PendingSwitch';
import { ON_CARD } from 'ui/stories/grounds';
import { ROW } from './stories.fixture';

/**
 * The kit's switch, drawn as a plate that says On or Off (`switch.recipe.ts`), whose change may be still out: it draws the look's wait
 * after its label and takes no other change. Its label is in the plate, or outside it in a settings row.
 */
const meta: Meta<typeof PendingSwitch> = {
  title: 'Look/PendingSwitch',
  component: PendingSwitch,
  args: { pending: true, onChange: fn() },
};
export default meta;

type Story = StoryObj<typeof PendingSwitch>;

/** Still out, on and off, beside one at rest: neither is drawn disabled. A click and Space change nothing, and the focus stays. */
export const RefusesASecondChange: Story = {
  render: (args) => (
    <div style={{ ...ON_CARD, ...ROW, display: 'flex' }}>
      <PendingSwitch {...args} isSelected>
        Read
      </PendingSwitch>
      <PendingSwitch {...args} isSelected={false}>
        Write
      </PendingSwitch>
      <PendingSwitch {...args} isSelected={false} pending={false}>
        At rest
      </PendingSwitch>
    </div>
  ),
  play: async ({ args, canvasElement, userEvent }) => {
    const read = within(canvasElement).getByRole('switch', { name: 'Read' });
    await userEvent.tab();
    await expect(read).toHaveFocus();
    await userEvent.keyboard(' ');
    await userEvent.click(read.closest('label')!);
    await expect(args.onChange).not.toHaveBeenCalled();
    await expect(read).toBeChecked();
    await expect(read).toBeEnabled();
    await expect(read).toHaveFocus();
    await expect(canvasElement.querySelectorAll('[data-pending]')).toHaveLength(2);
    atRest();
  },
};

/** As a settings row in a narrow column, with a line under its label: the wait stands beside the label, and nothing is cut. */
export const NarrowRow: Story = {
  render: (args) => (
    <div style={{ ...ON_CARD, width: 280 }}>
      <PendingSwitch {...args} isSelected labelPosition="start" supportingText="Every turn of every session loads it, asked for or not.">
        Load every turn
      </PendingSwitch>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const row = canvasElement.querySelector<HTMLElement>('[style*="width"]')!;
    await expect(row.scrollWidth).toBeLessThanOrEqual(row.clientWidth);
  },
};

/** The user a play function is handed. */
type User = Parameters<NonNullable<Story['play']>>[0]['userEvent'];

/** The switch named `name`, whole: the label around its input. */
const switchNamed = (root: HTMLElement, name: string) => within(root).getByRole('switch', { name }).closest('label')!;

/** Whether a press at `x` and `y` in the window lands on `held`. */
const landsOn = (held: Element, x: number, y: number) => held.contains(document.elementFromPoint(x, y));

/**
 * Presses one switch, puts the pointer on another and the keyboard's focus on a third, each held there: by touch for the press, so the
 * pointer that hovers is another's, and the Tab key last, so the focus shows its ring.
 */
async function holdStates(root: HTMLElement, userEvent: User) {
  await userEvent.pointer({ keys: '[TouchA>]', target: switchNamed(root, 'Pressed') });
  await userEvent.hover(switchNamed(root, 'Hover'));
  within(root).getByRole('switch', { name: 'Hover' }).focus();
  await userEvent.tab();
  await userEvent.tab();
  await expect(switchNamed(root, 'Pressed')).toHaveAttribute('data-pressed');
  await expect(switchNamed(root, 'Hover')).toHaveAttribute('data-hovered');
  await expect(switchNamed(root, 'Focus')).toHaveAttribute('data-focus-visible');
}

/** The label inside, in its eight states. Each is pressed 48 pixels high, and none takes a press meant for the one beside it. */
export const Inside: Story = {
  args: { pending: false },
  render: (args) => (
    <div style={{ ...ON_CARD, ...ROW, display: 'flex' }}>
      <PendingSwitch {...args}>Off</PendingSwitch>
      <PendingSwitch {...args} defaultSelected>
        Memory files
      </PendingSwitch>
      <PendingSwitch {...args}>Hover</PendingSwitch>
      <PendingSwitch {...args} defaultSelected>
        Pressed
      </PendingSwitch>
      <PendingSwitch {...args} defaultSelected>
        Focus
      </PendingSwitch>
      <PendingSwitch {...args} defaultSelected pending>
        Waiting
      </PendingSwitch>
      <PendingSwitch {...args} isDisabled>
        Disabled, off
      </PendingSwitch>
      <PendingSwitch {...args} isDisabled defaultSelected>
        Disabled, on
      </PendingSwitch>
    </div>
  ),
  play: async ({ canvasElement, userEvent }) => {
    const [off, on] = ['Off', 'Memory files'].map((name) => switchNamed(canvasElement, name));
    for (const one of [off, on]) {
      const { left, right, top, bottom } = one.getBoundingClientRect();
      await expect(bottom - top).toBe(36);
      for (const x of [left + 1, (left + right) / 2, right - 1])
        for (const y of [top - 5, bottom + 5]) await expect(landsOn(one, x, y)).toBe(true);
    }
    const [end, start] = [off.getBoundingClientRect().right, on.getBoundingClientRect().left];
    await expect(landsOn(on, end + 1, off.getBoundingClientRect().top + 18)).toBe(false);
    await expect(landsOn(off, start - 1, off.getBoundingClientRect().top + 18)).toBe(false);
    await holdStates(canvasElement, userEvent);
  },
};

/** The label outside, a settings row with its line: the cell alone is the plate, in the same eight states. */
export const Outside: Story = {
  args: { pending: false, labelPosition: 'start', supportingText: 'Fail the land step when the merge turns main red.' },
  render: (args) => (
    <div style={{ ...ON_CARD, width: 480 }}>
      <PendingSwitch {...args}>Off</PendingSwitch>
      <PendingSwitch {...args} defaultSelected>
        On
      </PendingSwitch>
      <PendingSwitch {...args}>Hover</PendingSwitch>
      <PendingSwitch {...args} defaultSelected>
        Pressed
      </PendingSwitch>
      <PendingSwitch {...args} defaultSelected>
        Focus
      </PendingSwitch>
      <PendingSwitch {...args} defaultSelected pending>
        Waiting
      </PendingSwitch>
      <PendingSwitch {...args} isDisabled>
        Disabled, off
      </PendingSwitch>
      <PendingSwitch {...args} isDisabled defaultSelected>
        Disabled, on
      </PendingSwitch>
    </div>
  ),
  play: async ({ canvasElement, userEvent }) => {
    await expect(switchNamed(canvasElement, 'Off').getBoundingClientRect().height).toBeGreaterThanOrEqual(48);
    await holdStates(canvasElement, userEvent);
  },
};

/** Turned by Space, in both forms: read by its name and its state, and never by the word drawn in its cell. */
export const Turns: Story = {
  args: { pending: false },
  render: (args) => (
    <div style={{ ...ON_CARD, width: 320 }}>
      <PendingSwitch {...args}>Skills</PendingSwitch>
      <PendingSwitch {...args} labelPosition="start" supportingText="Sessions may run with no wall.">
        Allow bare
      </PendingSwitch>
    </div>
  ),
  play: async ({ args, canvasElement, userEvent }) => {
    for (const name of ['Skills', 'Allow bare']) {
      const one = within(canvasElement).getByRole('switch', { name });
      await userEvent.tab();
      await expect(one).toHaveFocus();
      await userEvent.keyboard(' ');
      await expect(within(canvasElement).getByRole('switch', { name, checked: true })).toBe(one);
      await expect(args.onChange).toHaveBeenLastCalledWith(true);
      await userEvent.keyboard(' ');
      await expect(one).not.toBeChecked();
    }
    atRest();
  },
};
