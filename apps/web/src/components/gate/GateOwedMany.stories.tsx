import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor, within } from 'storybook/test';
import { compared, holds, lineOf } from '../../../.storybook/filesFrame';
import { fits, Placed, type GateArgs } from '../../../.storybook/gate';
import { forgetPictures, gateHandlers, owedMany, picturesAsked, picturesHandler } from '../../../.storybook/fixtures/gate';

/**
 * A gate that asks a yes for more pictures than a page can load at once: it asks for the pair shown and the next one, and for the
 * thumbnails of the plates in or near view, never for the rest.
 */
const meta: Meta<GateArgs> = {
  title: 'Run/GateOwedMany',
  tags: ['network'],
  parameters: { msw: [picturesHandler, ...gateHandlers()] },
  beforeEach: forgetPictures,
  args: { files: owedMany(160, 'wide'), place: 'page', width: 1200 },
  render: (args) => <Placed {...args} />,
};
export default meta;

type Story = StoryObj<GateArgs>;

/** Both pictures of each pair numbered so, as `wholeAsked` says them. */
const pairsOf = (...numbers: string[]) => numbers.flatMap((n) => [`page-${n}.png after`, `page-${n}.png before`]);
const wholeAsked = () => [...picturesAsked.whole].map((asked) => asked.slice(asked.indexOf('/') + 1)).sort();

/** Hundreds of pairs: four whole pictures at open, a few thumbnails, and one pair more once the first is accepted. */
export const Hundreds: Story = {
  play: async ({ canvasElement, userEvent }) => {
    await compared(canvasElement);
    await expect(lineOf(canvasElement)).toHaveTextContent('001/160');
    await waitFor(() => expect(wholeAsked()).toEqual(pairsOf('001', '002')));
    await waitFor(() => expect(picturesAsked.thumbnails.size).toBeGreaterThan(2));
    await expect(picturesAsked.thumbnails.size).toBeLessThanOrEqual(40);
    await userEvent.click(within(canvasElement).getByRole('radio', { name: 'Accept' }));
    await waitFor(() => expect(lineOf(canvasElement)).toHaveTextContent('002/160'));
    await compared(canvasElement);
    await waitFor(() => expect(wholeAsked()).toEqual(pairsOf('001', '002', '003')));
    await expect(picturesAsked.thumbnails.size).toBeLessThanOrEqual(40);
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  },
};

/** The same in a 360 px column, where nothing scrolls sideways and nothing of the frame is cut. */
export const HundredsNarrow: Story = {
  args: { files: owedMany(160, 'narrow'), width: 360 },
  play: async (context) => {
    await Hundreds.play?.(context);
    await fits(context.canvasElement);
    await holds(context.canvasElement.querySelector<HTMLElement>('[data-gate]')!);
  },
};
