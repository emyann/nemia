import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Plus } from 'lucide-react';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { Button } from 'ui/ds';
import { phone } from 'ui/stories/phone';
import { grown } from 'ui/stories/play';
import { page } from 'vitest/browser';
import { fits, settled, wears } from '../../../.storybook/dialog';
import { CutGrow } from './CutGrow';
import { CutTextField } from './CutTextField';
import { Form, FormFields } from './Form';

const NAME = 'Add a list';

interface Args {
  /** Whether it grows from a FAB at the window's corner, else from an outlined button. */
  fab: boolean;
  fields: number;
  pending: boolean;
  onSend: () => void;
}

/** A form of `fields` fields, grown from its button. */
function Adds({ fab, fields, pending, onSend }: Args) {
  const [isOpen, setOpen] = useState(false);
  return (
    <CutGrow
      press={
        fab ? (
          <Button variant="fab" icon={Plus} className="fixed end-4 bottom-4">
            {NAME}
          </Button>
        ) : (
          <Button variant="outlined">{NAME}</Button>
        )
      }
      title={NAME}
      placement={fab ? 'top end' : 'bottom start'}
      pending={pending}
      isOpen={isOpen}
      onOpenChange={setOpen}
    >
      <Form label={NAME} action={{ label: 'Add', onSend, pending, isDisabled: false, onCancel: () => setOpen(false) }}>
        <FormFields>
          {Array.from({ length: fields }, (_, at) => (
            <CutTextField key={at} label={`Line ${at + 1}`} value="Bread and lamps" onChange={fn()} />
          ))}
        </FormFields>
      </Form>
    </CutGrow>
  );
}

/**
 * The dialog's frame on a form that grows where its button stands, the page behind in use. Pictured under reduced motion, so each is drawn
 * at rest; Storybook shows it grow out of the press, then its mark drop into the tab and its ticks step out, and fold back.
 */
const meta: Meta<Args> = {
  title: 'Look/CutGrow',
  tags: ['overlay'],
  args: { fab: false, fields: 1, pending: false, onSend: fn() },
  render: (args) => (
    <div style={{ minHeight: args.fab || args.fields > 1 ? 'calc(100dvh - 3rem)' : 400 }}>
      <Adds {...args} />
    </div>
  ),
};
export default meta;

type Story = StoryObj<Args>;

/** Presses the button and answers the form it grew into, once it takes a pointer. */
const open = async (root: HTMLElement) => {
  await userEvent.click(within(root).getByRole('button', { name: NAME }));
  return grown(NAME);
};

/** From an outlined button, whose corner it keeps: Cancel, then the action, in yellow; Escape and Cancel fold it, the focus back. */
export const FromAButton: Story = {
  play: async ({ canvasElement, args }) => {
    const press = within(canvasElement).getByRole('button', { name: NAME });
    const from = press.getBoundingClientRect();
    await open(canvasElement);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(press).toHaveFocus());
    await userEvent.click(within(await open(canvasElement)).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(press).toHaveFocus());
    const form = await open(canvasElement);
    await wears('meaning-yours', ['Cancel', 'Add']);
    const { left, top } = (await settled()).box.getBoundingClientRect();
    await expect([left, top].map(Math.round)).toEqual([from.left, from.top].map(Math.round));
    await userEvent.click(within(form).getByRole('button', { name: 'Add' }));
    await userEvent.type(within(form).getByRole('textbox'), '{Enter}');
    await expect(args.onSend).toHaveBeenCalledTimes(2);
  },
};

/** From a FAB, whose end and foot it keeps. */
export const FromAFab: Story = {
  args: { fab: true },
  play: async ({ canvasElement }) => {
    const from = within(canvasElement).getByRole('button', { name: NAME }).getBoundingClientRect();
    await open(canvasElement);
    await wears('meaning-yours', ['Cancel', 'Add']);
    const { right, bottom } = (await settled()).box.getBoundingClientRect();
    await expect([right, bottom].map(Math.round)).toEqual([from.right, from.bottom].map(Math.round));
  },
};

/** In a phone's window: as wide as the window but for 16 pixels a side. */
export const Narrow: Story = {
  args: { fab: true },
  beforeEach: phone,
  play: async ({ canvasElement }) => {
    await open(canvasElement);
    await fits();
    const { left, right } = (await settled()).box.getBoundingClientRect();
    await expect([left, window.innerWidth - right]).toEqual([16, 16]);
  },
};

/** A form taller than the window: the screen scrolls, and the title and the deck stay. */
export const Tall: Story = {
  args: { fields: 12 },
  beforeEach: async () => {
    const { innerWidth, innerHeight } = window;
    await page.viewport(innerWidth, 480);
    return async () => {
      await page.viewport(innerWidth, innerHeight);
    };
  },
  play: async ({ canvasElement }) => {
    await open(canvasElement);
    const { box, held } = await settled();
    const screen = box.querySelector('[data-grown-screen]')!;
    await expect(screen.scrollHeight).toBeGreaterThan(screen.clientHeight);
    screen.scrollTop = screen.scrollHeight;
    await expect(screen.scrollTop).toBeGreaterThan(0);
    await fits();
    const edge = box.getBoundingClientRect();
    await expect([edge.top >= 16, edge.bottom <= window.innerHeight - 16]).toEqual([true, true]);
    await expect(held.getByRole('heading', { name: NAME }).getBoundingClientRect().top).toBeGreaterThan(edge.top);
    screen.scrollTop = 0;
  },
};

/** What it sent is out: Escape does not fold it, Cancel is off and the action waits in its place. */
export const Pending: Story = {
  render: function Sends(args) {
    const [pending, setPending] = useState(false);
    return (
      <div style={{ minHeight: 400 }}>
        <Adds {...args} pending={pending} onSend={() => setPending(true)} />
      </div>
    );
  },
  play: async ({ canvasElement }) => {
    const form = await open(canvasElement);
    await userEvent.click(within(form).getByRole('button', { name: 'Add' }));
    await expect(within(form).getByRole('button', { name: 'Add' })).toHaveAttribute('aria-disabled', 'true');
    await expect(within(form).getByRole('button', { name: 'Cancel' })).toBeDisabled();
    await userEvent.keyboard('{Escape}');
    await expect(form.closest('[data-exiting]')).toBeNull();
    await expect(await grown(NAME)).toBe(form);
  },
};
