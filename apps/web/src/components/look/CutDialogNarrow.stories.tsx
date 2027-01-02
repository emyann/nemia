import type { ComponentProps } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { Body, Button } from 'ui/ds';
import { phone } from 'ui/stories/phone';
import { fits, hatched, settled } from '../../../.storybook/dialog';
import { CutDialog } from './CutDialog';
import * as dialogs from './CutDialog.stories';
import * as forms from './CutDialogForm.stories';
import { CutPress } from './CutButton';
import { InDeck } from './InDeck';

/** The board's one dialog in a phone's window, 360 pixels wide: it is as wide as the window less its margins, and its buttons are whole. */
const meta: Meta<ComponentProps<typeof CutDialog>> = { ...dialogs.default, title: 'Look/CutDialogNarrow', beforeEach: phone };
export default meta;
type Story = StoryObj<ComponentProps<typeof CutDialog>>;

/** The lines beside the tab give way first, and the buttons hold their row. */
export const Narrow: Story = {
  args: dialogs.Final.args ?? {},
  play: async () => {
    await fits();
    await expect(hatched()).toBe(false);
  },
};

/** A form. */
export const NarrowForm: Story = {
  args: forms.AForm.args ?? {},
  play: async () => {
    await fits();
  },
};

/** An answer with two ways: its three buttons wrap in their order, the action last, at the right. */
export const NarrowThree: Story = {
  args: {
    kind: 'yours',
    title: 'Approve draft',
    children: (
      <>
        <Body size="medium">Two lists, one for each floor.</Body>
        <InDeck>
          {() => (
            <>
              <Button variant="outlined">Send back</Button>
              <CutPress>Approve</CutPress>
            </>
          )}
        </InDeck>
      </>
    ),
  },
  play: async () => {
    const { held } = await settled();
    await expect(held.getAllByRole('button').map((one) => one.textContent)).toEqual(['Cancel', 'Send back', 'Approve']);
    await fits();
  },
};
