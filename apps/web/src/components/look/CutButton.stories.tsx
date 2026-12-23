import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState, type ReactNode } from 'react';
import { expect, fireEvent, waitFor, within } from 'storybook/test';
import { atRest, tabStops, tabTo } from '../../../.storybook/play';
import { TextField } from '@/components/ui/ds';
import { CutButton, CutPress } from './CutButton';
import { ON_CARD } from './stories.fixture';

/**
 * The look's filled button with two cut corners: a link to a route, quiet, a quiet one beside a filled one, a button that is pressed, a
 * press that is disabled, and a press still out, alone and in a form of one field.
 */
const meta: Meta = { title: 'Look/CutButton' };
export default meta;

/** The button as a link: pressed, or Enter on it, it leads to its route once. */
export const Link: StoryObj = {
  render: () => (
    <div style={ON_CARD}>
      <CutButton to="." search={{ read: 'button' } as never}>
        Open the run
      </CutButton>
    </div>
  ),
};

/** The button as a link, quiet: no ground, the surface's ink inside a hairline, as a waiting card's one button. */
export const Quiet: StoryObj<typeof CutButton> = {
  args: { quiet: true },
  render: (args) => (
    <div style={ON_CARD}>
      <CutButton {...args} to="." search={{ read: 'button' } as never}>
        Open the run
      </CutButton>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const link = canvasElement.querySelector('[data-cut-button="link"]')!;
    await expect(link.getAttribute('data-quiet')).toBe('true');
    const fill = getComputedStyle(link.querySelector('[data-cut-shape]')!).backgroundColor;
    await expect(fill.endsWith(', 0)'), `a quiet button paints no ground: ${fill}`).toBe(true);
  },
};

/**
 * A filled press and a quiet link side by side, as a waiting card's Approve and Open the run: one height and one shape, the filled
 * one's, set apart by fill against hairline alone.
 */
export const Beside: StoryObj<typeof CutButton> = {
  args: { quiet: true, beside: true },
  render: (args) => (
    <div style={{ ...ON_CARD, display: 'flex', gap: 8, alignItems: 'center' }}>
      <CutPress>Approve design</CutPress>
      <CutButton {...args} to="." search={{ read: 'button' } as never}>
        Open the run
      </CutButton>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const [press, link] = [...canvasElement.querySelectorAll('[data-cut-shape]')].map((shape) => shape.getBoundingClientRect());
    await expect(link.height, 'the quiet one is as tall as the filled one').toBe(press.height);
    await expect(link.top, 'and stands on its line').toBe(press.top);
  },
};

/** A press on a card, which counts on its ground how many times it was pressed (`data-presses`). */
function Counted({ isDisabled = false }: { isDisabled?: boolean }) {
  const [presses, setPresses] = useState(0);
  return (
    <div data-presses={presses} style={ON_CARD}>
      <CutPress isDisabled={isDisabled} onPress={() => setPresses((n) => n + 1)}>
        Approve
      </CutPress>
    </div>
  );
}

/** How many times the press drawn in `canvas` was pressed. */
const pressesIn = (canvas: HTMLElement) => canvas.querySelector('[data-presses]')?.getAttribute('data-presses');

/** The button as a press: a button, no link, which Enter and Space each press once by the keyboard; its ring is the link's. */
export const Press: StoryObj = {
  render: () => <Counted />,
  play: async ({ canvasElement, userEvent }) => {
    await tabTo(userEvent, 'cutButton');
    await expect(canvasElement.querySelector('[data-cut-button]')?.tagName, 'the press is a button, no link').toBe('BUTTON');
    await expect(pressesIn(canvasElement)).toBe('0');
    await userEvent.keyboard('{Enter}');
    await expect(pressesIn(canvasElement), 'Enter presses it once').toBe('1');
    await userEvent.keyboard(' ');
    await expect(pressesIn(canvasElement), 'Space presses it once').toBe('2');
    atRest();
  },
};

/** A press that is disabled: it takes no press and no focus, draws no ring, and is drawn in the disabled ground and ink. */
export const DisabledPress: StoryObj = {
  render: () => <Counted isDisabled />,
  play: async ({ canvasElement, userEvent }) => {
    const button = canvasElement.querySelector<HTMLButtonElement>('[data-cut-button]');
    const stops = (await tabStops(userEvent)).filter((stop) => stop.marks.includes('cutButton'));
    await expect(stops, 'Tab passes the disabled press').toEqual([]);
    await fireEvent.click(button!);
    await expect(pressesIn(canvasElement), 'a click presses nothing').toBe('0');
    await expect(button?.disabled).toBe(true);
    await expect(button?.querySelectorAll('[data-cut-ring]').length, 'it draws no ring').toBe(0);
  },
};

/** A press whose first press starts a wait that never ends, counted on its ground (`data-presses`), and given `isDisabled` from then on. */
function StaysOut({ isDisabled = false }: { isDisabled?: boolean }) {
  const [presses, setPresses] = useState(0);
  return (
    <div data-presses={presses} style={ON_CARD}>
      <CutPress pending={presses > 0} isDisabled={isDisabled && presses > 0} onPress={() => setPresses((n) => n + 1)}>
        {presses > 0 ? 'Approving…' : 'Approve'}
      </CutPress>
    </div>
  );
}

/**
 * A press still out: the look's wait before its words, which stay its name. It takes no second press, by a click, Enter or Space, and
 * keeps its ground and the focus, whatever `isDisabled` says; its wait is said once.
 */
export const PendingPress: StoryObj<typeof CutPress> = {
  args: { isDisabled: true },
  render: ({ isDisabled }) => <StaysOut isDisabled={isDisabled} />,
  play: async ({ canvasElement, userEvent }) => {
    await tabTo(userEvent, 'cutButton');
    const ground = () => getComputedStyle(canvasElement.querySelector('[data-cut-shape]')!).backgroundColor;
    const before = ground();
    await userEvent.keyboard('{Enter}');
    const button = within(canvasElement).getByRole('button', { name: 'Approving…' });
    await userEvent.keyboard('{Enter}');
    await userEvent.keyboard(' ');
    await userEvent.click(button);
    await expect(pressesIn(canvasElement), 'a press still out takes no second one').toBe('1');
    await expect(button, 'it keeps the focus').toHaveFocus();
    await expect(button).toHaveAttribute('aria-disabled', 'true');
    await expect(ground(), 'it keeps its ground').toBe(before);
    await expect(button.querySelector('[data-pending]'), 'it draws the wait').not.toBeNull();
    await expect(within(canvasElement).queryByRole('progressbar'), 'the wait is hidden from a screen reader').toBeNull();
    await waitFor(() =>
      expect(document.querySelector('[data-slot="announcer"]'), 'a screen reader hears that it waits').toHaveTextContent('Working…'),
    );
    atRest();
  },
};

/** A form of one field whose submit starts a wait that never ends, counted on its ground (`data-presses`). */
function OneField({ children }: { children: ReactNode }) {
  const [sent, setSent] = useState(0);
  return (
    <form
      data-presses={sent}
      style={{ ...ON_CARD, display: 'flex', gap: 12, alignItems: 'center' }}
      onSubmit={(event) => {
        event.preventDefault();
        setSent((n) => n + 1);
      }}
    >
      <TextField label="Name" defaultValue="my-app" />
      <CutPress type="submit" pending={sent > 0}>
        {children}
      </CutPress>
    </form>
  );
}

/** A submit still out in a form of one field: Enter in the field, which the browser answers by clicking the submit, sends nothing more. */
export const PendingSubmit: StoryObj<typeof CutPress> = {
  args: { children: 'Make' },
  render: ({ children }) => <OneField>{children}</OneField>,
  play: async ({ canvasElement, userEvent }) => {
    await userEvent.type(within(canvasElement).getByRole('textbox', { name: 'Name' }), '{Enter}');
    await expect(pressesIn(canvasElement), 'Enter sends the form').toBe('1');
    await userEvent.keyboard('{Enter}');
    await expect(pressesIn(canvasElement), 'and sends nothing more while it is out').toBe('1');
    await expect(within(canvasElement).getByRole('button', { name: 'Make' })).toHaveAttribute('type', 'submit');
    atRest();
  },
};
