import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, within } from 'storybook/test';
import { phone } from 'ui/stories/phone';
import { settled } from 'ui/stories/play';
import { CutPress } from './CutButton';
import { CutDialog } from './CutDialog';
import { InDeck } from './InDeck';
import { fits, settled as dialogSettled } from '../../../.storybook/dialog';
import { useWhose, WhoseDecision } from './WhoseDecision';

/** An answer's press with the link beside it, in a row that wraps, `width` wide; the press waits while whose decision it is is not said. */
function BesideAPress({ width }: { width: number }) {
  const whose = useWhose();
  return (
    <div data-holder style={{ width, maxWidth: '100%' }}>
      <div className="flex flex-wrap items-center gap-3">
        <CutPress isDisabled={whose.decided === null}>Approve</CutPress>
        <WhoseDecision whose={whose} />
      </div>
    </div>
  );
}

/** The same in a dialog: the link at the left of its deck, before Cancel. */
function InADialog() {
  const whose = useWhose();
  return (
    <div style={{ minHeight: 'calc(100dvh - 3rem)' }}>
      <CutDialog kind="yours" title="Approve draft" isOpen onClose={() => undefined}>
        Two lists, one for each floor.
        <InDeck aside={<WhoseDecision whose={whose} />}>{() => <CutPress isDisabled={whose.decided === null}>Approve</CutPress>}</InDeck>
      </CutDialog>
    </div>
  );
}

/**
 * Whose decision an answer is, beside its press: one link at rest, the field it opens, and what the press's line then says. What moves: the
 * field opens under the press's line and closes back into it; still under reduced motion, as pictured.
 */
const meta: Meta<typeof BesideAPress> = {
  title: 'Look/WhoseDecision',
  component: BesideAPress,
  args: { width: 680 },
};
export default meta;

type Story = StoryObj<typeof BesideAPress>;

/** Presses the link, and types `name` in the field it opens, which has the focus. */
const says = async (root: HTMLElement, name: string) => {
  await userEvent.click(within(root).getByRole('button', { name: 'For someone else' }));
  const field = within(root).getByRole('textbox', { name: 'Their user name' });
  await expect(field).toHaveFocus();
  if (name) await userEvent.keyboard(name);
  return field;
};

/** The line's own reading: nothing runs past the column. */
const holds = async (root: HTMLElement) => {
  const holder = root.querySelector('[data-holder]')!;
  await expect(holder.scrollWidth).toBeLessThanOrEqual(holder.clientWidth);
};

/** At rest: the person's own decision, drawn as one link and nothing else. */
export const AtRest: Story = {
  play: async ({ canvas, canvasElement }) => {
    await expect(canvasElement.querySelector('[data-whose]')).toHaveAttribute('data-whose', 'own');
    await expect(canvas.getByRole('button', { name: 'Approve' })).toBeEnabled();
    await expect(canvas.queryByRole('textbox')).toBeNull();
  },
};

/** Opened with no name yet: the line asks whose decision it is, and the press waits. */
export const Opened: Story = {
  play: async ({ canvas, canvasElement }) => {
    await says(canvasElement, '');
    await expect(canvasElement.querySelector('[data-whose]')).toHaveAttribute('data-whose', 'waits');
    await expect(canvas.getByRole('button', { name: 'Approve' })).toBeDisabled();
    await settled(canvasElement);
  },
};

/** What is typed is no user's name: the field says so, and the press waits. */
export const NotAName: Story = {
  play: async ({ canvas, canvasElement }) => {
    const field = await says(canvasElement, 'Ann Lee');
    await expect(field).toBeInvalid();
    const middle = (one: Element) => (one.getBoundingClientRect().top + one.getBoundingClientRect().bottom) / 2;
    const close = canvas.getByRole('button', { name: 'My own decision' });
    await expect(Math.abs(middle(close) - middle(field)), 'the way out stays beside the field').toBeLessThanOrEqual(1);
    await expect(canvas.getByRole('button', { name: 'Approve' })).toBeDisabled();
    await settled(canvasElement);
  },
};

/** Named: the line says on whose word, and the press is free. */
export const Named: Story = {
  play: async ({ canvas, canvasElement }) => {
    await says(canvasElement, 'ann');
    await expect(canvasElement.querySelector('[data-decided="relayed"]')).toHaveTextContent("on ann's word");
    await expect(canvas.getByRole('button', { name: 'Approve' })).toBeEnabled();
    await settled(canvasElement);
  },
};

/** The same in a phone's column, with a long name: the field wraps under the press, and nothing runs past it. */
export const NamedNarrow: Story = {
  args: { width: 268 },
  play: async ({ canvasElement }) => {
    await says(canvasElement, 'release-manager-of-the-northern-office');
    await holds(canvasElement);
    await settled(canvasElement);
  },
};

/** By the keyboard alone: opened, and closed again, it is the person's own decision and the focus is back on the link. */
export const ClosedAgain: Story = {
  play: async ({ canvas, canvasElement }) => {
    canvas.getByRole('button', { name: 'For someone else' }).focus();
    await userEvent.keyboard('{Enter}');
    await userEvent.keyboard('ann');
    await userEvent.tab();
    await expect(canvas.getByRole('button', { name: 'My own decision' })).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    await expect(canvasElement.querySelector('[data-whose]')).toHaveAttribute('data-whose', 'own');
    await expect(canvas.getByRole('button', { name: 'For someone else' })).toHaveFocus();
    await settled(canvasElement);
  },
};

/** In a dialog of a phone's window, opened: it stands before Cancel, which the action follows. */
export const InADeckNarrow: Story = {
  tags: ['overlay'],
  beforeEach: phone,
  render: () => <InADialog />,
  play: async () => {
    const { dialog, held } = await dialogSettled();
    await expect(held.getAllByRole('button').map((one) => one.textContent)).toEqual(['For someone else', 'Cancel', 'Approve']);
    await says(dialog, 'ann');
    await fits();
  },
};
