import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { CARDS_ASKS, drawnIn, fits, gateIn, Placed, type GateArgs } from '../../../.storybook/gate';
import { EVERY_VIEW, gateHandlers, handing, NAMED_VIEW, viewedCloseout } from '../../../.storybook/fixtures/gate';
import { barValue } from '@/lib/bar';
import { ASKS, OWED, owed } from 'ui/stories/asked';
import { compared, holds } from 'ui/stories/filesFrame';
import { CHANGES, HANDED_BY } from 'ui/stories/handed';
import { cutting, settled, standing } from 'ui/stories/play';
import { KEEP, NO_PICK, TOLD } from 'ui/stories/questions';

/** Everything a gate may ask at once. */
const EVERYTHING = { ...CARDS_ASKS, questions: [KEEP], asks: [ASKS.toDo, ASKS.open], files: owed(OWED.home, OWED.runs) };

/** What a gate shows: Nemia's view where its step's author wrote none, the author's in its own order, and what that one leaves out. */
const meta: Meta<GateArgs> = {
  title: 'Run/GateContent',
  tags: ['network'],
  parameters: { msw: gateHandlers(), at: `/?bar=${barValue({ kind: 'run', run: HANDED_BY.run })}` },
  args: { place: 'sheet', width: 900 },
  render: (args) => <Placed {...args} />,
};
export default meta;

type Story = StoryObj<GateArgs>;

/** The same story in a 360 px column, where nothing scrolls sideways. */
const inColumn = (story: Story) =>
  ({
    ...story,
    args: { ...story.args, width: 360 },
    play: async (context) => {
      await story.play?.(context);
      await fits(context.canvasElement);
      await holds(context.canvasElement.querySelector<HTMLElement>('[data-gate]')!);
    },
  }) satisfies Story;

/** No view written, and everything asked: Nemia's, in its one order. A field with a thing to do and a wait says the wait in the frame. */
export const Default: Story = {
  args: { ...EVERYTHING, closeout: handing(CHANGES) },
  play: async ({ canvasElement }) => {
    await compared(canvasElement);
    await expect(drawnIn(canvasElement)).toEqual([
      'ChangedFiles',
      'Files',
      'Asks',
      'Changes',
      'Questions',
      'It hands on',
      'Budgets',
      'waits',
      'word',
    ]);
    await expect(canvasElement.querySelector('[data-gate-view]')).not.toHaveTextContent(ASKS.open.words);
    await expect(canvasElement.querySelectorAll('[data-gate-section="waits"] [data-ask]')).toHaveLength(1);
  },
};
export const DefaultNarrow = inColumn(Default);

/** A view that places every part, in an order of its own: nothing is added after it. */
export const EveryPartPlaced: Story = {
  args: { ...EVERYTHING, closeout: viewedCloseout([], EVERY_VIEW, CHANGES) },
  play: async ({ canvasElement }) => {
    await compared(canvasElement);
    await expect(drawnIn(canvasElement)).toEqual([
      'Budgets',
      'Before you answer',
      'Questions',
      'Changes',
      'ChangedFiles',
      'Files to look at',
      'Asks',
      'waits',
      'word',
    ]);
  },
};
export const EveryPartPlacedNarrow = inColumn(EveryPartPlaced);

/** A view that places none of what is asked: all of it stands after the view, in Nemia's order. */
export const AllAdded: Story = {
  args: { ...EVERYTHING, closeout: viewedCloseout() },
  play: async ({ canvasElement }) => {
    await compared(canvasElement);
    await expect(drawnIn(canvasElement)).toEqual(['ChangedFiles', 'Asks', 'Changes', 'Questions', 'Budgets', 'waits', 'word']);
    const [last, first] = ['[data-first]', '[data-asked]'].map((at) => canvasElement.querySelector(at)!.getBoundingClientRect());
    await expect(last.bottom, 'after the view').toBeLessThan(first.top);
  },
};
export const AllAddedNarrow = inColumn(AllAdded);

/** Several fields ask: each is headed by its own title, and its questions numbered on their own. */
export const SeveralFields: Story = {
  args: { width: 720, questions: [KEEP, TOLD], more: { whenItRuns: [NO_PICK] } },
  play: async ({ canvasElement }) => {
    const heads = [...canvasElement.querySelectorAll('[data-asked="Questions"]')].map((one) => one.getAttribute('aria-label'));
    await expect(heads).toEqual(['Open', 'When it runs']);
  },
};
export const SeveralFieldsNarrow = inColumn(SeveralFields);

/** The view as drawn: its counts, nothing wider than its column, and its text cut or `whole`. */
async function viewed(canvasElement: HTMLElement, counts: readonly string[], whole = false) {
  const view = canvasElement.querySelector<HTMLElement>('[data-gate-view]')!;
  await expect([...view.querySelectorAll('[data-count]')].map((one) => one.textContent)).toEqual(counts);
  await expect(view.scrollWidth, 'nothing scrolls sideways').toBeLessThanOrEqual(view.clientWidth);
  const text = view.querySelector('[data-view-text]')!;
  await expect(text.scrollHeight > text.clientHeight, 'its text is cut').toBe(!whole);
  return view;
}

/** Presses the way `name` and reads where it leads: the step's page, on the chip and at the field `to` names. */
async function leadsTo(canvasElement: HTMLElement, name: string, to: string) {
  await userEvent.click(within(canvasElement).getByRole('button', { name }));
  await waitFor(() => expect(standing(canvasElement.querySelector('[data-gate-view]')!)).toBe(`/runs/r-1/steps/design${to}`));
}

/**
 * An author's view with less room: the approach cut at four lines, two counts, the first three of nine risks, and the way to all nine under
 * them. That press leads to the step's page, on the chip that holds the risks and at them, though their title is bound to another field
 * before the list is; the frame's own leads to its first chip.
 */
export const Authored: Story = {
  args: { width: 640, closeout: viewedCloseout() },
  play: async ({ canvasElement }) => {
    const view = await viewed(canvasElement, ['25 files', '7 checks']);
    await expect(view.querySelectorAll('[data-first] li').length).toBe(3);
    await leadsTo(canvasElement, 'All of it, Approach', '?chip=out%3Aroot#field:approach');
    await leadsTo(canvasElement, 'All 9, Risks', '?chip=out%3Aroot#field:risks');
    await expect(gateIn(canvasElement).getByRole('link', { name: 'Read the spec' })).toHaveAttribute(
      'href',
      '/runs/r-1/steps/design?chip=thing%3Aspec',
    );
    await settled(canvasElement);
  },
};

/** The way to the whole of what the step made, reached by the keyboard: ringed all round, and nothing around it clips the ring. */
export const ReadFocused: Story = {
  args: { width: 640, closeout: viewedCloseout() },
  play: async ({ canvasElement }) => {
    const read = gateIn(canvasElement).getByRole('link', { name: 'Read the spec' });
    for (let left = 20; document.activeElement !== read && left > 0; left -= 1) await userEvent.tab();
    await expect(read).toHaveFocus();
    const ring = read.querySelector('[data-cut-ring]');
    await expect(ring, 'its ring is drawn').toBeVisible();
    await expect(cutting(ring!, canvasElement), 'none of it is cut').toEqual([]);
  },
};

/** The same with room: the text and the three risks are whole, and the way to all nine still stands. */
export const AuthoredWide: Story = {
  args: { width: 900, closeout: viewedCloseout() },
  play: async ({ canvasElement }) => {
    const view = await viewed(canvasElement, ['25 files', '7 checks'], true);
    await expect([...view.querySelectorAll('[data-read-all]')].map((way) => way.textContent)).toEqual(['All 9']);
  },
};

/** The step gave no checks and no risks: neither the count nor the group is said, and the rest is, its text headed by its field's name. */
export const EmptyField: Story = {
  args: { width: 640, closeout: viewedCloseout(['checks', 'risks'], NAMED_VIEW) },
  play: async ({ canvasElement }) => {
    const view = await viewed(canvasElement, ['25 files']);
    await expect(view.querySelector('[data-first], [data-view-group]')).toBeNull();
    await expect(view.querySelector('h3')).toHaveTextContent(/approach/i);
  },
};
