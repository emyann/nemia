import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor } from 'storybook/test';
import { judged, runViewOf, type UnjudgedRun } from '@/lib/api/judged';
import { openOf } from '@/lib/api/runs';
import { ENDED } from '@/lib/words';
import { CARD_RUNS, inFlightList, TARGET_RUNS } from '../../../.storybook/fixtures/runs';
import { rowOpens, standing } from '../../../.storybook/play';
import { FlightTable } from './FlightTable';

/** The runs in flight when nothing waits on you, as the page reads them: lgll being checked and two waiting on its checkout. */
const OPEN = openOf(inFlightList);

/** A run the list could not judge, its journal unread: a row of its own, under the judged ones. */
const UNJUDGED: UnjudgedRun = {
  id: 'board-a-run-whose-journal-is-torn-u9tn',
  factory: 'nemia',
  unjudged: 'its journal could not be read',
};

/** Whether the unjudged row's refusal is held to one line, cut with an ellipsis where it is longer, the whole of it in its title. */
const whyOnOneLine = async (canvas: HTMLElement) => {
  const why = canvas.querySelector<HTMLElement>(`tr[data-run="${UNJUDGED.id}"] [data-now-unreadable]`)!;
  const style = getComputedStyle(why);
  await expect([style.whiteSpace, style.textOverflow, style.overflow], 'the refusal is held to one line').toEqual([
    'nowrap',
    'ellipsis',
    'hidden',
  ]);
  await expect(why.title, 'the whole of it in its title').toBe(UNJUDGED.unjudged);
};

/** The judged runs every row's words can name. */
const AMONG = OPEN.inFlight.filter((run) => judged(run));

/** The runs in flight, the kit's dense table in the look's cut frame: each row opens its run, as its title does. */
const meta: Meta<typeof FlightTable> = {
  title: 'Run/FlightTable',
  component: FlightTable,
  args: { runs: [...OPEN.inFlight, UNJUDGED], among: AMONG, asOf: new Date(OPEN.asOf) },
  render: (args) => (
    <div style={{ width: 1100 }}>
      <FlightTable {...args} />
    </div>
  ),
};
export default meta;

type Story = StoryObj<typeof FlightTable>;

/** The row of `id` in the story. */
const rowOf = (canvas: HTMLElement, id: string) => canvas.querySelector<HTMLElement>(`tr[data-run="${id}"]`)!;

/**
 * Three judged runs and one the list could not judge: a press on a label inside a row follows the label, not the row; the pointer on a
 * row lights it and Enter opens its run, the judged row and the unjudged alike. The last row, at the frame's foot, is lit by the layer
 * `TableAtCut` lays on it in the cut's shape, which the look's browser test reads in pixels (`test/e2e/cuts.test.ts`).
 */
export const InFlight: Story = {
  play: async ({ canvasElement, userEvent }) => {
    const lgll = rowOf(canvasElement, TARGET_RUNS.lgll.metadata.name);
    const label = lgll.querySelector<HTMLElement>('[data-label="area=api"]')!;
    await userEvent.click(label);
    await waitFor(() => expect(standing(lgll), 'the label is followed, not the row').toBe('/labels/area/api'));
    await userEvent.unhover(label);
    await rowOpens(userEvent, lgll, `/runs/${TARGET_RUNS.lgll.metadata.name}`);
    const foot = rowOf(canvasElement, UNJUDGED.id);
    const [layer, row, box] = [
      canvasElement.querySelector('[data-framed-foot]')!.getBoundingClientRect(),
      foot.getBoundingClientRect(),
      canvasElement.querySelector('[data-framed-end]')!.getBoundingClientRect(),
    ];
    await expect([layer.top, layer.bottom], "the foot's state layer runs from the last row's top to the box's foot").toEqual([
      row.top,
      box.bottom,
    ]);
    await rowOpens(userEvent, foot, `/runs/${UNJUDGED.id}`);
    await whyOnOneLine(canvasElement);
  },
};

/** What the api says of a step whose pull request's checks run: a sentence that ends on an address longer than the note's column. */
const CI_WAIT = '`ci` at 749dcf915183 is still queued: https://github.com/emyann/nemia/actions/runs/51340245618/job/158616247222';

/** A run whose wait ends on a long address: the address breaks inside its column and never runs over the graph beside it. */
export const LongAddress: Story = {
  args: {
    runs: AMONG.filter((run) => run.id === TARGET_RUNS.lgll.metadata.name).map((run) => ({
      ...run,
      steps: run.steps.map((step) => (step.name === 'land' ? { ...step, now: CI_WAIT } : step)),
    })),
  },
  play: async ({ canvasElement }) => {
    const words = rowOf(canvasElement, TARGET_RUNS.lgll.metadata.name).querySelector<HTMLElement>('[data-now-words]')!;
    await expect(words).toHaveTextContent(CI_WAIT);
    const column = words.closest('[data-run-note]')!.getBoundingClientRect();
    const drawn = Math.max(...[...words.querySelectorAll('span')].flatMap((part) => [...part.getClientRects()].map((line) => line.right)));
    await expect(drawn, 'no word runs past the column').toBeLessThanOrEqual(column.right + 1);
  },
};

/**
 * One run whose design is done and whose next node files cards, in a table `width` across.
 * @param which The run: none filed and implement at work, or one filed and implement still to come.
 * @param width How wide the table is, in pixels.
 */
const cardRun = (which: 'noneFiled' | 'oneFiled', width: number) =>
  ({
    args: { runs: openOf({ ...inFlightList, items: [CARD_RUNS[which]] }).inFlight },
    render: (args) => (
      <div style={{ width }}>
        <FlightTable {...args} />
      </div>
    ),
  }) satisfies Story;

/** No card filed and implement at work: the row stands on implement, at work, and never says sent. */
export const NoneFiled: Story = {
  ...cardRun('noneFiled', 1100),
  play: async ({ canvasElement }) => {
    const row = rowOf(canvasElement, CARD_RUNS.noneFiled.metadata.name);
    await expect(row.querySelector('[data-now]')).toHaveAttribute('data-now', 'alive');
    await expect(row.querySelector('[data-now-words]'), 'implement says nothing yet, and the node before it nothing at all').toBeNull();
  },
};

/** One card filed and implement still to come: the row says what was filed. */
const saysFiled: Story['play'] = async ({ canvasElement }) => {
  const words = rowOf(canvasElement, CARD_RUNS.oneFiled.metadata.name).querySelector('[data-now-words]');
  await expect(words?.textContent).toBe('filed 1 card');
};

/** One card filed and implement still to come, in a wide table. */
export const OneFiled: Story = { ...cardRun('oneFiled', 1100), play: saysFiled };

/** The same in a narrow column: the words stand under the title, whole. */
export const OneFiledPhone: Story = { ...cardRun('oneFiled', 360), play: saysFiled };

/** The run merged, its card node having filed nothing: the row says how it ended, not that node's sending. */
export const Merged: Story = {
  ...cardRun('noneFiled', 1100),
  args: {
    runs: [
      {
        ...runViewOf(CARD_RUNS.merged),
        wallMs: 0,
        finishedAt: CARD_RUNS.merged.status.finishedAt ?? null,
        clock: null,
        stepCosts: null,
        waitingSince: null,
      },
    ],
  },
  play: async ({ canvasElement }) => {
    const words = rowOf(canvasElement, CARD_RUNS.merged.metadata.name).querySelector('[data-now-words]');
    await expect(words?.textContent).toBe(ENDED.succeeded.word);
  },
};

/** The graph of the row of `id`, its box, and its title's. */
const partsOf = (canvas: HTMLElement, id: string) => {
  const row = rowOf(canvas, id);
  return {
    title: row.querySelector<HTMLElement>('a[href^="/runs/"]')!.getBoundingClientRect(),
    graph: row.querySelector<HTMLElement>('[data-run-steps]')!,
    marks: row.querySelector<HTMLElement>('[data-run-marks]')!,
    row,
  };
};

/**
 * What a row stacked in one cell holds: its graph whole (no scroll in its box, its marks beside it), under its text at the text's left
 * edge, and the table with no sideways scroll.
 */
const stacksWhole = async (canvas: HTMLElement) => {
  const box = canvas.querySelector<HTMLElement>('[data-table-box]')!;
  await expect(box.scrollWidth <= box.clientWidth + 1, 'the table does not scroll sideways').toBe(true);
  for (const run of AMONG) {
    const { title, graph, marks, row } = partsOf(canvas, run.id);
    await expect(graph.scrollWidth <= graph.clientWidth + 1, 'the graph is whole').toBe(true);
    await expect(Math.abs(graph.getBoundingClientRect().left - title.left) <= 1, "the graph stands at the text's left edge").toBe(true);
    await expect(graph.getBoundingClientRect().top >= title.bottom, 'the graph stands under the text').toBe(true);
    await expect(row.querySelectorAll('td').length, 'the row is one cell').toBe(1);
    const [g, m] = [graph.getBoundingClientRect(), marks.getBoundingClientRect()];
    if (marks.childElementCount > 0)
      await expect(
        m.left >= g.right - 1 || m.top >= g.bottom - 1,
        'the marks stand beside the graph, or under it where there is no room',
      ).toBe(true);
  }
};

/**
 * The same list at 560 wide, a phone held sideways: the two columns no longer fit, so each row stacks, its text and then its graph
 * under it at the text's left edge, its marks beside the graph; the table does not scroll.
 */
export const Narrow: Story = {
  render: (args) => (
    <div style={{ width: 560 }}>
      <FlightTable {...args} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    await stacksWhole(canvasElement);
    const { title, row } = partsOf(canvasElement, TARGET_RUNS.lgll.metadata.name);
    const note = row.querySelector<HTMLElement>('[data-run-note]');
    await expect(note, 'the run being checked says a note').not.toBeNull();
    await expect(note!.getBoundingClientRect().top >= title.bottom - 1, 'the note stands under its title').toBe(true);
  },
};

/** The same list at 360 wide, a phone held upright: the rows stack as at 560, in the room of a narrow column. */
export const Phone: Story = {
  render: (args) => (
    <div style={{ width: 360 }}>
      <FlightTable {...args} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    await stacksWhole(canvasElement);
    await whyOnOneLine(canvasElement);
  },
};
