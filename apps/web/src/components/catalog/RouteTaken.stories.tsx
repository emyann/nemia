import type { Meta, StoryObj } from '@storybook/react-vite';
import type { StepRoute } from 'objects';
import { expect } from 'storybook/test';
import { routeTold } from '../../../.storybook/fixtures/nodes';
import { contextOf } from '../../../.storybook/fixtures/viewContext';
import { RouteTaken } from './RouteTaken';

/** What a story draws: what the condition says of its routing, null while it has answered none, and the width of its view. */
type Args = { said: StepRoute | null; width: number };

/** Each step a condition may start, whether it was, and the word that starts it: columns where there is room, stacked rows where not. */
const meta: Meta<Args> = {
  title: 'Run/RouteTaken',
  args: { said: { kind: 'took', route: 'small', by: 'table' }, width: 784 },
  render: ({ said, width }) => (
    <div data-box className="@container/view" style={{ width }}>
      <RouteTaken context={contextOf({ data: routeTold(said) })} />
    </div>
  ),
};
export default meta;

type Story = StoryObj<typeof meta>;

/** Reads each row's result, in order, `end` the run's own; and refuses a row wider than the view. */
const reads =
  (...results: string[]) =>
  async ({ canvasElement }: { canvasElement: HTMLElement }) => {
    const rows = [...canvasElement.querySelectorAll<HTMLElement>('[data-route-row]')];
    await expect(rows.map((row) => `${row.dataset.routeRow || 'end'} ${row.dataset.result}`)).toEqual(results);
    const box = canvasElement.querySelector('[data-box]')!;
    await expect(box.scrollWidth).toBeLessThanOrEqual(box.clientWidth);
  };

/** A route taken: what it starts, one of them started by two routes, and what it skips. */
export const Taken: Story = { play: reads('build taken', 'notes taken', 'split skipped', 'end skipped') };

/** The same in a phone's column. */
export const TakenNarrow: Story = { ...Taken, args: { width: 336 } };

/** A route that ends the run: every step skipped. */
export const EndsTheRun: Story = {
  args: { said: { kind: 'took', route: 'nothing', by: 'table' } },
  play: reads('build skipped', 'notes skipped', 'split skipped', 'end taken'),
};

/** The same in a phone's column. */
export const EndsTheRunNarrow: Story = { ...EndsTheRun, args: { ...EndsTheRun.args, width: 336 } };

/** No route answered yet: every row open. */
export const NotAnswered: Story = { args: { said: null }, play: reads('build open', 'notes open', 'split open', 'end open') };

/** The same in a phone's column. */
export const NotAnsweredNarrow: Story = { ...NotAnswered, args: { said: null, width: 336 } };

/** A route proposed at the gate: what it would start, and nothing skipped yet. */
export const Proposed: Story = {
  args: { said: { kind: 'proposes', route: 'large', by: 'judge' } },
  play: reads('build open', 'notes proposed', 'split proposed', 'end open'),
};

/** The same in a phone's column. */
export const ProposedNarrow: Story = { ...Proposed, args: { ...Proposed.args, width: 336 } };

/** A route a person gave by hand: it reads as any route taken. */
export const ByHand: Story = {
  args: { said: { kind: 'took', route: 'large', by: 'person' } },
  play: reads('build skipped', 'notes taken', 'split taken', 'end skipped'),
};

/** The same in a phone's column. */
export const ByHandNarrow: Story = { ...ByHand, args: { ...ByHand.args, width: 336 } };
