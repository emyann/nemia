import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import { Body, Button } from 'ui/ds';
import { settled } from '../../../.storybook/dialog';
import { CutPress } from './CutButton';
import { CutDialog } from './CutDialog';
import { InDeck } from './InDeck';

/** An answer whose buttons stand where it is drawn, or in the deck of the dialog it stands in: what it says of itself is the same. */
function Answer() {
  return (
    <>
      <Body size="medium">Two lists, one for each floor.</Body>
      <InDeck aside={<Body size="small">Left out: the attic</Body>}>
        {(inDeck) => (
          <>
            {inDeck && <Button variant="outlined">Send back</Button>}
            <CutPress>Approve</CutPress>
            {!inDeck && <Button variant="outlined">Send back</Button>}
          </>
        )}
      </InDeck>
    </>
  );
}

const meta: Meta<{ close: () => void }> = { title: 'Look/InDeck', args: { close: fn() } };
export default meta;
type Story = StoryObj<{ close: () => void }>;

/** On a page: its buttons under it, with no Cancel, since nothing closes. */
export const InPlace: Story = {
  render: () => (
    <div className="flex flex-col items-start gap-3">
      <Answer />
    </div>
  ),
  play: async ({ canvas }) => {
    await expect(canvas.getAllByRole('button').map((one) => one.textContent)).toEqual(['Approve', 'Send back']);
  },
};

/** In a dialog: in its deck, what it leaves out after the tab, then the dialog's own Cancel, and the action last. */
export const InADialog: Story = {
  tags: ['overlay'],
  render: ({ close }) => (
    <div style={{ minHeight: 'calc(100dvh - 3rem)' }}>
      <CutDialog kind="yours" title="Approve draft" width={640} isOpen onClose={close}>
        <Answer />
      </CutDialog>
    </div>
  ),
  play: async ({ args }) => {
    const { box } = await settled();
    const deck = within(box.querySelector<HTMLElement>('[data-dialog-deck]')!);
    await expect(deck.getByText('Left out: the attic')).toBeVisible();
    await expect(deck.getAllByRole('button').map((one) => one.textContent)).toEqual(['Cancel', 'Send back', 'Approve']);
    await userEvent.click(deck.getByRole('button', { name: 'Cancel' }));
    await expect(args.close).toHaveBeenCalledOnce();
  },
};
