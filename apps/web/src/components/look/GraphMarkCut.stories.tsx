import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { GraphMark } from './GraphMark';

/** A line of steps with a round between two of them, its last one gated. */
const LINE = {
  graph: {
    roots: ['gather'],
    nodes: ['gather', 'outline', 'write', 'illustrate', 'publish'].map((name) => ({ name, kind: 'step' as const })),
    edges: [
      { from: 'gather', to: 'outline', kind: 'after' as const },
      { from: 'outline', to: 'write', kind: 'after' as const },
      { from: 'write', to: 'illustrate', kind: 'after' as const },
      { from: 'illustrate', to: 'publish', kind: 'after' as const },
      { from: 'illustrate', to: 'write', kind: 'loop' as const, rounds: 5 },
    ],
  },
  gates: [{ step: 'outline' }, { step: 'publish' }],
};

/**
 * GraphMark where something stands against what it writes: a gate's tick beside a name, and the edge of a box too narrow for it, at any
 * place it is scrolled to.
 */
const meta: Meta<{ width: number; arrows: boolean }> = {
  title: 'Look/GraphMarkCut',
  args: { width: 480, arrows: false },
  render: ({ width, arrows }) => (
    <div style={{ width, padding: 24 }}>
      <GraphMark size="s" arrows={arrows} workflow={LINE} />
    </div>
  ),
};
export default meta;
type Story = StoryObj<typeof meta>;

/** The last step gated, with room for the whole graph: its tick, then its name, clear of it. */
export const EndsAtAGate: Story = {
  args: { width: 640 },
  play: async ({ canvasElement }) => {
    const tick = canvasElement.querySelector('[data-gate="publish"]')!.getBoundingClientRect();
    const named = canvasElement.querySelector('[data-named="publish"]')!;
    await expect(canvasElement.querySelector('[data-cut]'), 'the whole graph is drawn').toBeNull();
    const name = named.getBoundingClientRect();
    await expect(name.left - tick.right).toBeGreaterThanOrEqual(4);
  },
};

/** The words of the graph an edge of its box runs through, seen all the same. */
const cutThrough = (box: HTMLElement) => {
  const edge = box.getBoundingClientRect();
  return [...box.querySelectorAll('[data-named] > *, [data-loop-label]')]
    .filter((word) => {
      const at = word.getBoundingClientRect();
      const crossed = [edge.left, edge.right].some((x) => at.left < x - 1 && at.right > x + 1);
      return crossed && word.closest('[data-cut]') === null;
    })
    .map((word) => word.textContent);
};

/** In a box too narrow for it: what an edge would cut is left out whole, wherever it is scrolled, and is there again once it fits. */
export const Narrow: Story = {
  args: { width: 280 },
  play: async ({ canvasElement }) => {
    await document.fonts.ready;
    const box = canvasElement.querySelector<HTMLElement>('[data-scrolls]')!;
    const left = new Set<string>();
    for (let at = 0; at <= box.scrollWidth - box.clientWidth; at += 12) {
      box.scrollLeft = at;
      box.dispatchEvent(new Event('scroll'));
      await waitFor(() => expect(cutThrough(box), `scrolled ${at} px`).toEqual([]));
      for (const one of box.querySelectorAll('[data-named][data-cut]')) left.add(one.getAttribute('data-named')!);
    }
    await expect(left.size, 'an edge did meet some').toBeGreaterThan(0);
    box.scrollLeft = 0;
    await waitFor(() => expect(getComputedStyle(box.querySelector('[data-named="gather"]')!).opacity).toBe('1'));
    await expect(getComputedStyle(box).maskImage, 'its edge fades where more lies beyond it').toContain('linear-gradient');
  },
};

/** On its own in a narrow page, an arrow to each side under it: a press moves it, cuts no name, and it stays where it was put. */
export const NarrowWithArrows: Story = {
  args: { width: 280, arrows: true },
  play: async ({ canvasElement }) => {
    await document.fonts.ready;
    const box = canvasElement.querySelector<HTMLElement>('[data-scrolls]')!;
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Scroll right' }));
    await waitFor(() => expect(box.scrollLeft).toBe(box.clientWidth - 48));
    await waitFor(() => expect(cutThrough(box)).toEqual([]));
    box.parentElement!.style.width = '200px';
    await waitFor(() => expect(box.clientWidth).toBe(200));
    await expect(box.scrollLeft, 'its room changed and it did not go back').toBeGreaterThan(0);
  },
};
