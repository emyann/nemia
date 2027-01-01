import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, spyOn, userEvent, within } from 'storybook/test';
import { CLOSEOUT_PREVIEW, GATE_PREVIEW, shownAs } from '../../../.storybook/fixtures/views';
import { Form } from '@/components/look';
import type { PreviewShown } from '@/lib/useViewPreview';
import { ViewPreview } from './ViewPreview';

/** What a drawing is drawn from, the room it has, and what hears a send of the form it stands in. */
type Args = { use: 'closeout' | 'gate'; shown: PreviewShown; width: number; onSend: () => void };

/** A view drawn before it is saved, in a form as its two forms hold it, a story a state of its drawing. */
const meta: Meta<Args> = {
  title: 'Factory/ViewPreview',
  args: { use: 'closeout', shown: shownAs(CLOSEOUT_PREVIEW), width: 560, onSend: fn() },
  render: ({ use, shown, width, onSend }) => (
    <div data-width={width} style={{ maxWidth: width }}>
      <Form action={{ label: 'Save', onSend, pending: false, isDisabled: false }}>
        <ViewPreview use={use} shown={shown} />
      </Form>
    </div>
  ),
};
export default meta;

type Story = StoryObj<Args>;

/** The word over the drawing, and whether a drawing stands under it, all of it inside its column. */
const says =
  (word: string, drawn: boolean) =>
  async ({ canvasElement }: { canvasElement: HTMLElement }) => {
    const preview = within(canvasElement);
    await expect(preview.getByText('Preview')).toBeVisible();
    await expect(preview.getAllByRole('status')[0]).toHaveTextContent(word);
    await expect(preview.queryByText('Sample notes') !== null).toBe(drawn);
    const box = canvasElement.querySelector<HTMLElement>('[data-width]')!;
    await expect(box.scrollWidth).toBeLessThanOrEqual(box.clientWidth);
  };

/** A closeout, filled with values Nemia made: drawn as a real one is, read and not answered. */
export const Closeout: Story = { play: says('Example', true) };

/**
 * Chooses an option and types a budget, then presses Enter in it: the answers are kept in the drawing, no request leaves the page, and the
 * form is not sent.
 */
const answersTheGate: Story['play'] = async ({ canvasElement, args }) => {
  const asked = spyOn(window, 'fetch');
  const preview = within(canvasElement);
  await userEvent.click(preview.getByRole('radio', { name: /The second/ }));
  await expect(preview.getByRole('radio', { name: /The second/ })).toBeChecked();
  const amount = preview.getByRole('textbox', { name: /^The budget of next-step/ });
  await userEvent.clear(amount);
  await userEvent.type(amount, '7{Enter}');
  await expect(amount).toHaveValue('$7.00');
  await expect(args.onSend).not.toHaveBeenCalled();
  await expect(asked).not.toHaveBeenCalled();
  const box = canvasElement.querySelector<HTMLElement>('[data-width]')!;
  await expect(box.scrollWidth).toBeLessThanOrEqual(box.clientWidth);
  await userEvent.tab();
};

/** A gate, answered in the drawing: its answers go nowhere. */
export const Gate: Story = { args: { use: 'gate', shown: shownAs(GATE_PREVIEW) }, play: answersTheGate };

/** The same in a phone's column. */
export const GateNarrow: Story = { args: { use: 'gate', shown: shownAs(GATE_PREVIEW), width: 328 }, play: answersTheGate };

/** The first drawing on its way. */
export const First: Story = {
  args: { shown: shownAs(CLOSEOUT_PREVIEW, { stand: 'first', drawn: null }) },
  play: says('Waiting', false),
};

/** The last good drawing, while the next is on its way. */
export const Kept: Story = { args: { shown: shownAs(CLOSEOUT_PREVIEW, { stand: 'kept' }) }, play: says('Waiting', true) };

/** The last good drawing of a view the preview now refuses, and why. */
export const Previous: Story = {
  args: {
    shown: shownAs(CLOSEOUT_PREVIEW, {
      stand: 'old',
      refusals: [{ of: 'view', node: 'root', reason: 'TooDeep', message: 'The view is nested past 200 levels. Nest it less.' }],
    }),
  },
  play: says('Previous', true),
};

/** A person who may read but not edit: why there is no drawing. */
export const Barred: Story = {
  args: { shown: shownAs(CLOSEOUT_PREVIEW, { stand: 'none', drawn: null, barred: true }) },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText('Only an editor can preview a view.')).toBeVisible();
  },
};
