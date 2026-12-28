import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor, within } from 'storybook/test';
import { compared, holds, lineOf } from '../../../.storybook/filesFrame';
import { fits, Placed, type GateArgs } from '../../../.storybook/gate';
import { forgetPictures, gateHandlers, owedMany, picturesAsked, picturesHandler } from '../../../.storybook/fixtures/gate';

/**
 * A gate that asks a yes for more pictures than a page can load at once: it asks for the previews of the pair shown and of the
 * next one, and for the thumbnails of the plates in or near view, never for the rest, and for no original.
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

/** Both pictures of each pair numbered so, as `previewsAsked` says them. */
const pairsOf = (...numbers: string[]) => numbers.flatMap((n) => [`page-${n}.png after`, `page-${n}.png before`]);
const previewsAsked = () => [...picturesAsked.previews].map((asked) => asked.slice(asked.indexOf('/') + 1)).sort();

/** Presses an arrow in the frame so many times, faster than any file it passes stays: no timer runs between two of them. */
const burst = async (root: HTMLElement, key: 'ArrowLeft' | 'ArrowRight', times: number) => {
  for (let pressed = 0; pressed < times; pressed += 1) {
    lineOf(root).dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    // oxlint-disable-next-line no-await-in-loop -- one press at a time, each drawn before the next
    await Promise.resolve();
  }
};

/** The name of the file held ahead of the one shown. */
const heldAhead = (root: HTMLElement) => root.querySelector('[data-ahead] img')?.getAttribute('alt');

/**
 * Hundreds of pairs: four previews at open, a few thumbnails, and one pair more once the first is accepted. An arrow held down asks
 * for none of the pairs it passes, and the one held ahead is the one an answer goes on to, past those answered.
 */
export const Hundreds: Story = {
  play: async ({ canvasElement, userEvent }) => {
    await compared(canvasElement);
    await expect(lineOf(canvasElement)).toHaveTextContent('001/160');
    await waitFor(() => expect(previewsAsked()).toEqual(pairsOf('001', '002')));
    await waitFor(() => expect(picturesAsked.thumbnails.size).toBeGreaterThan(2));
    await expect(picturesAsked.thumbnails.size).toBeLessThanOrEqual(40);
    await userEvent.click(within(canvasElement).getByRole('radio', { name: 'Accept' }));
    await waitFor(() => expect(lineOf(canvasElement)).toHaveTextContent('002/160'));
    await compared(canvasElement);
    await waitFor(() => expect(previewsAsked()).toEqual(pairsOf('001', '002', '003')));
    await expect(picturesAsked.thumbnails.size).toBeLessThanOrEqual(40);
    await burst(canvasElement, 'ArrowRight', 30);
    await expect(lineOf(canvasElement)).toHaveTextContent('032/160');
    await compared(canvasElement);
    await waitFor(() => expect(previewsAsked()).toEqual(pairsOf('001', '002', '003', '032', '033')));
    await userEvent.click(within(canvasElement).getByRole('radio', { name: 'Accept' }));
    await waitFor(() => expect(lineOf(canvasElement)).toHaveTextContent('033/160'));
    await waitFor(() => expect(heldAhead(canvasElement)).toContain('page-034'));
    await burst(canvasElement, 'ArrowLeft', 2);
    await expect(lineOf(canvasElement)).toHaveTextContent('031/160');
    await waitFor(() => expect(heldAhead(canvasElement)).toContain('page-033'));
    await expect(previewsAsked()).toEqual(pairsOf('001', '002', '003', '031', '032', '033', '034'));
    await expect([...picturesAsked.originals]).toEqual([]);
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
