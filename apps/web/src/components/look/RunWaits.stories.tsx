import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { Column, Table, TableBody, TableHeader } from '@/components/ui/ds';
import { runViewOf } from '@/lib/api/judged';
import { waitingRun, type WaitState } from '../../../.storybook/fixtures/waits';
import { nowColumnWidth, noteColumnWidth, Run } from './Run';

/** The instant the stories' answer was read at. */
const AS_OF = new Date('2026-11-15T18:00:00.000Z');

/** The run waiting on the condition at `state`, as the list carries one. */
const listed = (state: WaitState) => {
  const run = waitingRun(state);
  return { ...runViewOf(run), wallMs: 0, finishedAt: null, clock: null, stepCosts: null, waitingSince: null };
};

/** A run whose step waits on a condition, as a row of the runs list and as a card: a story a state, each narrow and wide. */
const meta: Meta<typeof Run> = { title: 'Look/RunWait', component: Run, args: { asOf: AS_OF } };
export default meta;
type Story = StoryObj<typeof Run>;

/** What every one holds: one condition's line for each run, inside no press or link, nothing wider than its box. */
const says =
  (states: readonly WaitState[]) =>
  async ({ canvasElement }: { canvasElement: HTMLElement }) => {
    const lines = [...canvasElement.querySelectorAll<HTMLElement>('[data-waits-on]')];
    await expect(lines).toHaveLength(states.length);
    for (const line of lines) {
      await expect(line.scrollWidth).toBeLessThanOrEqual(line.clientWidth);
      await expect(line.closest('a, button')).toBeNull();
    }
  };

/** The run as a card at `state`, in a column `width` across. */
const card = (state: WaitState, width: number) =>
  ({
    render: (args) => (
      <div style={{ width, maxWidth: '100%' }}>
        <Run {...args} run={listed(state)} size="lg" />
      </div>
    ),
    play: says([state]),
  }) satisfies Story;

const ROWS = ['running', 'plain', 'unwritten', 'down'] as const;

/** Rows of the runs list in a column `width` across, one a state. */
const rows = (width: number) =>
  ({
    render: (args) => {
      const runs = ROWS.map((state) => ({ ...listed(state), id: `${state}-lgll` }));
      const graph = nowColumnWidth(runs, runs);
      return (
        <div style={{ width, maxWidth: '100%', overflowX: 'auto' }}>
          <Table aria-label="Runs in flight" density="dense" style={{ minWidth: 320 + graph, tableLayout: 'fixed' }}>
            <TableHeader>
              <Column id="run" isRowHeader>
                Run
              </Column>
              <Column id="now" style={{ width: graph }}>
                Now
              </Column>
            </TableHeader>
            <TableBody>
              {runs.map((run) => (
                <Run key={run.id} {...args} run={run} size="md" layout="row" noteWidth={noteColumnWidth(runs)} />
              ))}
            </TableBody>
          </Table>
        </div>
      );
    },
    play: says(ROWS),
  }) satisfies Story;

/** Rows: a state, none, nothing written, and the writer down. */
export const Rows: Story = rows(1100);
export const RowsNarrow: Story = rows(480);

/** The writer gave a state. */
export const Coded: Story = card('running', 460);
export const CodedNarrow: Story = card('running', 328);

/** The writer gave none: the status, and the first sentence of its message. */
export const NoState: Story = card('plain', 460);
export const NoStateNarrow: Story = card('plain', 328);

/** Its writer is down: why, and the command to copy. */
export const WriterDown: Story = card('down', 460);
export const WriterDownNarrow: Story = card('down', 328);

/** Past its hour, it waits on you. */
export const Overdue: Story = card('overdue', 460);
