import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, within } from 'storybook/test';
import { atRest } from 'ui/stories/play';
import { Form, FormFields, FormSection, type FormAction } from './Form';
import { FormField } from './FormField';
import { Refusal } from 'ui/parts';
import { ON_PLAIN } from 'ui/stories/grounds';

/** What a story draws: the action's state, the room, the columns, and whether the last send was refused. */
interface Args {
  width: number;
  columns: 1 | 2 | 3;
  /** The form's action; none for a form that sends nothing. */
  action?: FormAction;
  refused: boolean;
}

const onSend = fn();
const onDiscard = fn();
const onCancel = fn();

/** The action at rest: nothing changed, so nothing to send. */
const REST: FormAction = { label: 'Save', onSend, pending: false, isDisabled: true, note: 'New runs use the saved version.' };

/** The action once something changed. */
const CHANGED: FormAction = { ...REST, isDisabled: false, onDiscard };

/** A text field that keeps what is typed in it. */
function Typed({ start, ...field }: { label: string; hint: string; start: string; wide?: boolean; area?: 'small' }) {
  const [value, setValue] = useState(start);
  return <FormField {...field} value={value} onChange={setValue} />;
}

/** A form: its fields in their order, what a send was refused for, and its one action. */
const meta: Meta<Args> = {
  title: 'Look/Form',
  args: { width: 560, columns: 2, action: REST, refused: false },
  beforeEach: () => {
    onSend.mockClear();
    onDiscard.mockClear();
    onCancel.mockClear();
  },
  render: ({ width, columns, action, refused }) => (
    <div style={{ ...ON_PLAIN, padding: 0 }}>
      <div data-room style={{ width }}>
        <Form
          label="The shop"
          action={action}
          refusal={refused && <Refusal error={new Error('The shop is open: close it first.')} not="Not saved" />}
        >
          <FormFields columns={columns}>
            <Typed label="Name" hint="Lowercase, dashes." start="corner-shop" />
            <Typed label="Street" hint="Where it stands." start="Mill Lane" />
            <Typed label="Town" hint="The nearest one." start="Harbour" />
            <Typed label="What it sells" hint="One line." start="Bread and lamps" wide />
          </FormFields>
          <FormSection legend="Hours">
            <Typed label="Days" hint="One a line." start="Monday" area="small" />
          </FormSection>
        </Form>
      </div>
    </div>
  ),
};
export default meta;

type Story = StoryObj<Args>;

/** The one-line field named `name` in `canvas`. */
const fieldIn = (canvas: HTMLElement, name: string) => within(canvas).getByRole('textbox', { name });

/** The press that sends the form in `canvas`. */
const saveIn = (canvas: HTMLElement) => within(canvas).getByRole('button', { name: 'Save' });

/** At rest: nothing changed, so its action is off and there is nothing to discard. */
export const AtRest: Story = {
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole('form', { name: 'The shop' })).toBeVisible();
    await expect(saveIn(canvasElement)).toBeDisabled();
    await expect(within(canvasElement).queryByRole('button', { name: 'Discard changes' })).toBeNull();
  },
};

/** Changed: a press of the action or Enter in a field sends it, once each, and Discard changes throws it away. */
export const Changed: Story = {
  args: { action: CHANGED },
  play: async ({ canvasElement, userEvent }) => {
    const at = window.location.href;
    await userEvent.click(saveIn(canvasElement));
    await expect(onSend).toHaveBeenCalledTimes(1);
    await userEvent.type(fieldIn(canvasElement, 'Name'), '{Enter}');
    await expect(onSend).toHaveBeenCalledTimes(2);
    await expect(window.location.href, 'the browser sends nothing itself').toBe(at);
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Discard changes' }));
    await expect(onDiscard).toHaveBeenCalledTimes(1);
    await expect(onSend, 'to discard is not to send').toHaveBeenCalledTimes(2);
    atRest();
  },
};

/** Sending: the action keeps its word, draws the wait and takes no second press, and Discard changes is off. */
export const Sending: Story = {
  args: { action: { ...CHANGED, pending: true } },
  play: async ({ canvasElement, userEvent }) => {
    await userEvent.click(saveIn(canvasElement));
    await userEvent.type(fieldIn(canvasElement, 'Name'), '{Enter}');
    await expect(onSend).not.toHaveBeenCalled();
    await expect(within(canvasElement).getByRole('button', { name: 'Discard changes' })).toBeDisabled();
    atRest();
  },
};

/**
 * Cancels: in a page, the action stands at the left with Cancel after it, which sends nothing; it is off while the send is out, and not
 * while there is nothing to send.
 */
export const Cancels: Story = {
  args: { action: { ...REST, onCancel } },
  render: ({ action }) => (
    <div style={{ ...ON_PLAIN, padding: 0 }}>
      <div className="flex flex-col gap-8" style={{ width: 560 }}>
        <Form label="Nothing to send" action={action}>
          <Typed label="Name" hint="Lowercase, dashes." start="corner-shop" />
        </Form>
        <Form label="Being sent" action={action && { ...action, isDisabled: false, pending: true, quiet: true }}>
          <Typed label="Name" hint="Lowercase, dashes." start="corner-shop" />
        </Form>
      </div>
    </div>
  ),
  play: async ({ canvasElement, userEvent }) => {
    const buttonsOf = (form: string) => within(within(canvasElement).getByRole('form', { name: form })).getAllByRole('button');
    const names = buttonsOf('Nothing to send').map((one) => one.textContent);
    await expect(names, 'after the action').toEqual(['Save', 'Cancel']);
    const page = within(canvasElement).getByRole('form', { name: 'Nothing to send' });
    await expect(buttonsOf('Nothing to send')[0].getBoundingClientRect().left, 'at the left').toBe(page.getBoundingClientRect().left);
    await expect(buttonsOf('Being sent')[1], 'off while the send is out').toBeDisabled();
    await userEvent.click(buttonsOf('Nothing to send')[1]);
    await expect(onCancel).toHaveBeenCalledTimes(1);
    await expect(onSend, 'to cancel is not to send').not.toHaveBeenCalled();
    atRest();
  },
};

/** Quiet: a send that writes nothing yet is outlined, as tall as the filled one, and sends as it does. */
export const Quiet: Story = {
  args: { action: { label: 'Save', onSend, pending: false, isDisabled: false, quiet: true } },
  play: async ({ canvasElement, userEvent }) => {
    await expect(saveIn(canvasElement).querySelector('[data-cut-hairline]')).not.toBeNull();
    await userEvent.click(saveIn(canvasElement));
    await expect(onSend).toHaveBeenCalledTimes(1);
    atRest();
  },
};

/** Refused: why stands after the last field and before the action. */
export const Refused: Story = {
  args: { action: CHANGED, refused: true },
  play: async ({ canvasElement }) => {
    const refusal = canvasElement.querySelector('[data-refused]')!;
    const after = (node: Node, other: Node) => (other.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
    await expect(after(refusal, fieldIn(canvasElement, 'Days')), 'after the last field').toBe(true);
    await expect(after(saveIn(canvasElement), refusal), 'before the action').toBe(true);
  },
};

/** No action: a form whose field writes as it is typed draws no button, and Enter in it leaves the page where it is. */
export const NoAction: Story = {
  render: ({ width }) => (
    <div style={{ ...ON_PLAIN, padding: 0 }}>
      <div style={{ width }}>
        <Form>
          <Typed label="Name" hint="Kept as it is typed." start="corner-shop" />
        </Form>
      </div>
    </div>
  ),
  play: async ({ canvasElement, userEvent }) => {
    const sent = fn((event: Event) => event.defaultPrevented);
    window.addEventListener('submit', sent, { once: true });
    await expect(within(canvasElement).queryByRole('button')).toBeNull();
    await userEvent.type(fieldIn(canvasElement, 'Name'), '{Enter}');
    await expect(sent, 'the form keeps the browser from sending it').toHaveReturnedWith(true);
    atRest();
  },
};

/** Three columns where the form has the room: three fields a row, a wide one on a row of its own. */
export const ThreeColumns: Story = {
  args: { width: 960, columns: 3 },
  play: async ({ canvasElement }) => {
    const box = (name: string) => fieldIn(canvasElement, name).closest('[data-slot="text-field"]')!.getBoundingClientRect();
    await expect(box('Street').top).toBe(box('Name').top);
    await expect(box('Town').top).toBe(box('Name').top);
    await expect(box('What it sells').top).toBeGreaterThan(box('Town').top);
    await expect(box('What it sells').width, 'the whole row').toBe(box('Town').right - box('Name').left);
  },
};

/** Narrow: one column whatever is asked, and nothing past its edge. */
export const Narrow: Story = {
  args: { width: 328, columns: 3, action: CHANGED, refused: true },
  play: async ({ canvasElement }) => {
    const left = (name: string) => fieldIn(canvasElement, name).getBoundingClientRect().left;
    await expect([left('Street'), left('Town')]).toEqual([left('Name'), left('Name')]);
    const room = canvasElement.querySelector('[data-room]')!;
    await expect(room.scrollWidth).toBeLessThanOrEqual(room.clientWidth);
  },
};
