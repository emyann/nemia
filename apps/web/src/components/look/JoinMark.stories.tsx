import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from 'react-aria-components';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import type { MarkSize } from '../../../contracts/graph-mark.contract';
import { JOIN_GRAPH, joinCodes, JOINS, sentOf, type JoinState } from '../../../.storybook/fixtures/join';
import { cn, focusRing } from 'ui/ds/utils';
import { GraphMark, type GraphRun } from './GraphMark';

/**
 * A join on its graph, in each of its states: its glyph, two chevrons pointing back, how many of its parts are done, the part that needs
 * the person, and the bars before it. Each state is drawn wide, where the graph stands at M, and in a column of 360 pixels, where it
 * stands at S with the count beside the glyph.
 */
const meta: Meta<{ state: JoinState }> = {
  title: 'Look/GraphMark/Join',
  render: ({ state }) => <BothWidths state={state} />,
};
export default meta;

type Story = StoryObj<{ state: JoinState }>;

const SUCCEEDED = { phase: 'succeeded', reason: 'Succeeded', on: null, via: null, note: null, roundDue: false } as const;

/** A run of the book whose join stands at `state`. */
const runAt = (state: JoinState) => {
  const join = JOINS[state];
  const ended = join.passedAt !== null;
  return {
    steps: [
      { name: 'plan', ...SUCCEEDED },
      { name: 'split', ...SUCCEEDED, reason: 'Sent', sent: sentOf(join) },
      { name: 'join', ...SUCCEEDED, ...joinCodes(join), join },
      { name: 'edit', ...SUCCEEDED, phase: ended ? 'running' : 'pending', reason: ended ? 'Running' : 'Pending' },
    ],
    graph: JOIN_GRAPH,
    gates: [],
    cancelledAt: null,
  } satisfies GraphRun;
};

const AGENTS = new Map([
  ['plan', { agent: 'Editor', said: '' }],
  ['edit', { agent: 'Editor', said: '' }],
]);

function BothWidths({ state }: { state: JoinState }) {
  return (
    <div className="flex flex-col gap-8 bg-background p-6">
      {[680, 360].map((width) => (
        <div key={width} data-width={width} style={{ width, maxWidth: '100%' }}>
          <GraphMark size="m" fit run={runAt(state)} named={AGENTS} />
        </div>
      ))}
    </div>
  );
}

/** The graph drawn in the box `width` wide, once it stands at `size`. */
const graphAt = async (canvas: HTMLElement, width: number, size: MarkSize) => {
  const box = canvas.querySelector<HTMLElement>(`[data-width="${width}"]`)!;
  await waitFor(() => expect(box.querySelector('[data-graph-mark]')).toHaveAttribute('data-size', size));
  return box;
};

/** That the join says `count` under its name when wide, `figure` beside its glyph when narrow, and draws a bar for each of `bars`. */
const says = async (canvas: HTMLElement, count: string, figure: string, bars: readonly string[]) => {
  const wide = await graphAt(canvas, 680, 'm');
  await expect(wide.querySelector('[data-named="join"] [data-join-count]')?.textContent).toBe(count);
  await expect([...wide.querySelectorAll('[data-bar]')].map((bar) => bar.getAttribute('data-bar'))).toEqual(bars);
  const narrow = await graphAt(canvas, 360, 's');
  await expect(narrow.querySelector('[data-figure="join"]')?.textContent).toBe(figure);
  await expect(narrow.querySelector('[data-step="join"] [role="img"]')?.getAttribute('aria-label')).toContain(count);
};

/** The join waits: three of its five parts are done, the fourth is at work, the fifth has not started. */
export const Waiting: Story = {
  args: { state: 'waiting' },
  play: async ({ canvasElement }) => {
    await says(canvasElement, '3 of 5 done', '3/5', ['done', 'done', 'done', 'alive', 'todo']);
    await expect(canvasElement.querySelector('[data-part-needs]')).toBeNull();
  },
};

/** A part at work beside one whose run only waits on a condition: violet for the first alone, the other's bar half filled in sage. */
export const WaitingOnACondition: Story = {
  args: { state: 'condition' },
  play: async ({ canvasElement }) => {
    await says(canvasElement, '2 of 5 done', '2/5', ['done', 'done', 'alive', 'half', 'todo']);
    await expect(canvasElement.querySelectorAll('[data-join-bars] [data-half]')).toHaveLength(1);
    await expect(canvasElement.querySelector('[data-part-needs]')).toBeNull();
  },
};

/** A part waits on the person: the join is theirs, and names the part, linked to its run. */
export const WaitingOnYou: Story = {
  args: { state: 'asks' },
  play: async ({ canvasElement }) => {
    await says(canvasElement, '3 of 5 done', '3/5', ['done', 'done', 'done', 'yours', 'alive']);
    await expect(canvasElement.querySelector('[data-step="join"]')).toHaveAttribute('data-mark', 'yours');
    const wide = await graphAt(canvasElement, 680, 'm');
    await expect(within(wide).getByRole('link', { name: 'chapter-4' })).toHaveAttribute('href', '/runs/chapter-4-r4');
    await expect(wide.querySelector('[data-part-needs]')?.textContent).toBe('chapter-4needs you');
  },
};

/** A person released the last part: the join passed with four done and one released. */
export const Released: Story = {
  args: { state: 'released' },
  play: async ({ canvasElement }) => says(canvasElement, '4 of 5 done, 1 released', '4/5', ['done', 'done', 'done', 'done', 'rest']),
};

/** The split had no part: the join passed at once, with no bar. */
export const NoPart: Story = {
  args: { state: 'noPart' },
  play: async ({ canvasElement }) => says(canvasElement, 'no part', '0', []),
};

/** Every part is done, and the run goes on. */
export const Done: Story = {
  args: { state: 'done' },
  play: async ({ canvasElement }) => says(canvasElement, '5 of 5 done', '5/5', ['done', 'done', 'done', 'done', 'done']),
};

/** At the smallest size each state says its count beside the glyph, with room for two figures of two digits before the next node. */
export const Small: Story = {
  args: { state: 'waiting' },
  render: () => (
    <div className="flex w-fit flex-col gap-5 bg-background p-6">
      {(['waiting', 'asks', 'released', 'noPart', 'done', 'many'] as const).map((state) => (
        <div key={state} data-small={state}>
          <GraphMark size="xs" run={runAt(state)} />
        </div>
      ))}
    </div>
  ),
  play: async ({ canvasElement }) => {
    const row = canvasElement.querySelector<HTMLElement>('[data-small="many"]')!;
    const figure = row.querySelector('[data-figure="join"]')!;
    await expect(figure.textContent).toBe('12/15');
    await expect(figure.getBoundingClientRect().right).toBeLessThanOrEqual(
      row.querySelector('[data-step="edit"] [data-node]')!.getBoundingClientRect().left,
    );
  },
};

function Finishing() {
  const [state, setState] = useState<JoinState>('waiting');
  return (
    <div className="flex flex-col items-start gap-6 bg-background p-6">
      <Button onPress={() => setState('oneMore')} className={cn('cursor-pointer text-on-surface underline', focusRing())}>
        Finish chapter 4
      </Button>
      <GraphMark size="m" run={runAt(state)} named={AGENTS} />
    </div>
  );
}

/** A part finishes: its count rolls from three to four, once, and its bar takes the ink of done where it stands. Still where asked. */
export const APartFinishes: Story = {
  args: { state: 'waiting' },
  render: () => <Finishing />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: 'Finish chapter 4' }));
    const count = canvasElement.querySelector('[data-join-count]')!;
    const rolling = count.querySelector('[data-rolling-count]')!;
    await expect(rolling).toHaveAttribute('data-rolling-count', matchMedia('(prefers-reduced-motion: reduce)').matches ? 'still' : 'up');
    await waitFor(() => expect(rolling).toHaveAttribute('data-rolling-count', 'still'));
    await expect(count.textContent).toBe('4 of 5 done');
    await expect(canvasElement.querySelectorAll('[data-bar="done"]')).toHaveLength(4);
  },
};
