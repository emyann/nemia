import { useState, type ComponentProps } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import { Button } from 'ui/ds';
import { grown } from 'ui/stories/play';
import { fits, settled, pressOutside, wears } from '../../../.storybook/dialog';
import { CutDialog } from './CutDialog';
import { CutGrow } from './CutGrow';
import * as dialogs from './CutDialog.stories';
import { CutPress } from './CutButton';
import { CutTextField } from './CutTextField';
import { Form, FormFields } from './Form';

/** The board's one dialog with a form in it: the fields in its screen, which scrolls where they are many, and the buttons in its deck. */
const meta: Meta<ComponentProps<typeof CutDialog>> = { ...dialogs.default, title: 'Look/CutDialogForm' };
export default meta;
type Story = StoryObj<ComponentProps<typeof CutDialog>>;

/** A form of `fields` fields, whose first a person types in. */
function Lines({ fields, onSend }: { fields: number; onSend: () => void }) {
  const [text, setText] = useState('');
  return (
    <Form label="Add a list" action={{ label: 'Add', onSend, pending: false, isDisabled: false, onCancel: fn() }}>
      <FormFields>
        <CutTextField label="Name" value={text} onChange={setText} />
        {Array.from({ length: fields - 1 }, (_, at) => (
          <CutTextField key={at} label={`Line ${at + 1}`} value="Bread and lamps" onChange={fn()} />
        ))}
      </FormFields>
    </Form>
  );
}

const sent = fn();

/**
 * A form: its fields in the screen, its buttons in the deck, which send it from there. A press outside closes it untouched, and leaves it
 * once a field is changed, so nothing typed is lost; Escape closes it all the same.
 */
export const AForm: Story = {
  args: {
    kind: 'yours',
    title: 'Add a list',
    question: 'Everyone in the house sees it.',
    mark: 'template',
    children: <Lines fields={2} onSend={sent} />,
  },
  play: async ({ args }) => {
    sent.mockClear();
    await wears('meaning-yours', ['Cancel', 'Add']);
    const { held } = await settled();
    const field = held.getByRole('textbox', { name: 'Name' });
    await userEvent.click(field);
    await pressOutside();
    await expect(args.onClose, 'nothing was typed').toHaveBeenCalledOnce();
    await userEvent.type(field, 'Market');
    await userEvent.click(held.getByRole('button', { name: 'Add' }));
    await expect(sent).toHaveBeenCalledOnce();
    await pressOutside();
    await expect(args.onClose, 'what was typed is kept').toHaveBeenCalledOnce();
    await userEvent.keyboard('{Escape}');
    await expect(args.onClose).toHaveBeenCalledTimes(2);
  },
};

/** A form taller than the window: the screen scrolls, and the title and the deck stay. */
export const LongForm: Story = {
  args: { kind: 'yours', title: 'Add a list', children: <Lines fields={14} onSend={fn()} /> },
  play: async () => {
    const { box, held } = await settled();
    const screen = box.querySelector('[data-slot="dialog-body"]')!;
    await expect(screen.scrollHeight).toBeGreaterThan(screen.clientHeight);
    screen.scrollTop = screen.scrollHeight;
    await expect(held.getByRole('heading', { name: 'Add a list' })).toBeVisible();
    await fits();
    screen.scrollTop = 0;
  },
};

/** A button that grows into a form of one field. */
function AddsAList() {
  const [isOpen, setOpen] = useState(false);
  return (
    <CutGrow press={<Button variant="outlined">Add a list</Button>} title="Add a list" isOpen={isOpen} onOpenChange={setOpen}>
      <Lines fields={1} onSend={fn()} />
    </CutGrow>
  );
}

/** A form grown from a button of the dialog's own screen: its buttons stand in its own deck, and the dialog's deck keeps its own. */
export const HoldsAQuestion: Story = {
  args: {
    title: 'The words it was told',
    children: <AddsAList />,
  },
  play: async () => {
    const { box, held } = await settled();
    await userEvent.click(held.getByRole('button', { name: 'Add a list' }));
    const question = await grown('Add a list');
    const own = within(question.querySelector<HTMLElement>('[data-dialog-deck]')!);
    await expect(own.getAllByRole('button').map((one) => one.textContent)).toEqual(['Cancel', 'Add']);
    const deck = within(box.querySelector<HTMLElement>('[data-dialog-deck]')!);
    await expect(deck.getAllByRole('button').map((one) => one.textContent)).toEqual(['Close']);
  },
};

/** A form in a tall screen: its mark drops from just above the tab, and what sends it closes it, Enter in a field too. */
export const OpensTall: Story = {
  args: { kind: 'yours', title: 'Add a list' },
  render: function Tall({ kind, title }) {
    const [isOpen, setOpen] = useState(false);
    const close = () => setOpen(false);
    return (
      <div style={{ minHeight: 'calc(100dvh - 3rem)' }}>
        <CutPress data-opens onPress={() => setOpen(true)}>
          Add a list
        </CutPress>
        <CutDialog kind={kind} title={title} fromYours isOpen={isOpen} onClose={close}>
          <Lines fields={14} onSend={close} />
        </CutDialog>
      </div>
    );
  },
};
