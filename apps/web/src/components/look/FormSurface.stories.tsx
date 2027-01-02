import type { ReactNode } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { Button, GrowSurface, GrowTrigger, Popover, PopoverTrigger, SideSheet } from 'ui/ds';
import { phone } from 'ui/stories/phone';
import { grown } from 'ui/stories/play';
import { CutDialog } from './CutDialog';
import { CutTextField } from './CutTextField';
import { Form, type FormAction, FormFields, FormsFloat } from './Form';

/** What a story draws: the action its form is given. */
interface Args {
  action: FormAction;
}

const NAME = 'Add a line';

/** The action of a form in what closes. */
const ACTION: FormAction = { label: 'Add', onSend: fn(), pending: false, isDisabled: false, onCancel: fn() };

/** The same with all a row can hold. */
const FULL: FormAction = { ...ACTION, onDiscard: fn(), note: 'New runs use it.' };

/** A form of one field, which is told nothing of the surface it is drawn in. */
const form = (action: FormAction) => (
  <Form label={NAME} action={action}>
    <FormFields>
      <CutTextField label="Text" value="Bread and lamps" onChange={fn()} />
    </FormFields>
  </Form>
);

/** The press a popover or a grown surface opens from, in the middle of the window. */
const opener = (inside: ReactNode) => <div className="flex justify-center pt-16">{inside}</div>;

/**
 * One form in each surface that floats: its buttons stand at the right, Cancel first and the action last. In a page they are
 * `Look/Form`'s. Each stands on a ground tall enough to picture what opens over it.
 */
const meta: Meta<Args> = {
  title: 'Look/FormSurface',
  args: { action: ACTION },
  tags: ['overlay'],
  decorators: [
    (Story) => (
      <div style={{ minHeight: 560 }}>
        <Story />
      </div>
    ),
  ],
};
export default meta;

type Story = StoryObj<Args>;

/** Reads the form in `surface`: its buttons, in the order of `names`, end at its right edge, and nothing runs past it. */
const standsRight = async (surface: HTMLElement, names: readonly string[] = ['Cancel', 'Add']) => {
  const drawn = within(surface).getByRole('form', { name: NAME });
  const buttons = within(drawn).getAllByRole('button');
  await expect(buttons.map((one) => one.textContent)).toEqual(names);
  await expect(Math.abs(drawn.getBoundingClientRect().right - buttons.at(-1)!.getBoundingClientRect().right)).toBeLessThan(1);
  await expect(drawn.scrollWidth).toBeLessThanOrEqual(drawn.clientWidth);
};

/** The dialog called `NAME`, once it stands still. */
const opened = async () => {
  const dialog = await within(document.body).findByRole('dialog', { name: NAME });
  await waitFor(() => expect(dialog.closest('[data-entering]')).toBeNull());
  return dialog;
};

/** In a dialog, with a note and Discard changes: in its deck, the note after the tab, then Cancel, Discard changes and the action. */
export const InDialog: Story = {
  args: { action: FULL },
  render: ({ action }) => (
    <CutDialog kind="yours" isOpen title={NAME} onClose={fn()}>
      {form(action)}
    </CutDialog>
  ),
  play: async ({ args }) => {
    const dialog = await opened();
    const deck = dialog.querySelector<HTMLElement>('[data-dialog-deck]')!;
    const buttons = within(deck).getAllByRole('button');
    await expect(buttons.map((one) => one.textContent)).toEqual(['Cancel', 'Discard changes', 'Add']);
    await expect(within(within(dialog).getByRole('form', { name: NAME })).queryAllByRole('button')).toEqual([]);
    await expect(Math.abs(deck.getBoundingClientRect().right - buttons.at(-1)!.getBoundingClientRect().right)).toBeLessThan(1);
    await expect(deck.scrollWidth).toBeLessThanOrEqual(deck.clientWidth);
    await expect(within(deck).getByText('New runs use it.')).toBeVisible();
    await userEvent.click(buttons.at(-1)!);
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Text' }), '{Enter}');
    await expect(args.action.onSend).toHaveBeenCalledTimes(2);
  },
};

/** The same in a phone's window: the note goes over the buttons, which wrap in their order, the action last. */
export const InDialogNarrow: Story = { ...InDialog, beforeEach: phone };

/** In a popover. */
export const InPopover: Story = {
  render: ({ action }) =>
    opener(
      <PopoverTrigger>
        <Button variant="outlined">{NAME}</Button>
        <Popover aria-label={NAME} className="w-80">
          {form(action)}
        </Popover>
      </PopoverTrigger>,
    ),
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: NAME }));
    await standsRight(await opened());
  },
};

/** The same in a phone's window. */
export const InPopoverNarrow: Story = { ...InPopover, beforeEach: phone };

/** In a side sheet over the page. */
export const InSheet: Story = {
  render: ({ action }) => (
    <SideSheet variant="modal" title={NAME} isOpen className="ml-auto min-w-0">
      {form(action)}
    </SideSheet>
  ),
  play: async () => {
    await standsRight(await opened());
  },
};

/** The same in a phone's window. */
export const InSheetNarrow: Story = { ...InSheet, beforeEach: phone };

/** In the frame's side sheet docked beside the page, which is no dialog and says so itself (`FormsFloat`). */
export const Docked: Story = {
  tags: ['!overlay'],
  render: ({ action }) => (
    <SideSheet isOpen className="w-[400px]">
      <FormsFloat>{form(action)}</FormsFloat>
    </SideSheet>
  ),
  play: async ({ canvasElement }) => {
    await standsRight(canvasElement);
  },
};

/** In the surface a button grows into. */
export const Grown: Story = {
  render: ({ action }) =>
    opener(
      <GrowTrigger>
        <Button variant="outlined">{NAME}</Button>
        <GrowSurface head="title" title={NAME} className="w-96">
          {form(action)}
        </GrowSurface>
      </GrowTrigger>,
    ),
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: NAME }));
    await standsRight(await grown(NAME));
  },
};

/** The same in a phone's window. */
export const GrownNarrow: Story = { ...Grown, beforeEach: phone };
