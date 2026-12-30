/**
 * What the stories of the runs graph share: the graph held as the runs page holds it, its tools in a row over it, and what their plays
 * read of it.
 */
import { useSuspenseQuery } from '@tanstack/react-query';
import { Suspense, useState } from 'react';
import { expect, waitFor } from 'storybook/test';
import { openRunsQuery } from '../src/lib/api/runs';
import { openRows } from '../src/lib/factory';
import { RunsGraph } from '../src/components/run/RunsGraph';
import { LIBRARY } from './fixtures/runsGraph';

/** The graph over the open runs the api answers. */
function Read({ tools }: { tools: Element | null }) {
  const { data } = useSuspenseQuery(openRunsQuery(LIBRARY));
  return <RunsGraph open={openRows(data)} asOf={new Date(data.asOf)} tools={tools} />;
}

/** The graph in a room of `width` by `height` pixels, its tools in the row over it. */
export function GraphInRoom({ width, height }: { width: number; height: number }) {
  const [tools, setTools] = useState<HTMLElement | null>(null);
  return (
    <div className="@container/page flex flex-col gap-3 bg-background p-4" style={{ width, height }}>
      <div ref={setTools} className="flex justify-end" />
      <Suspense>
        <Read tools={tools} />
      </Suspense>
    </div>
  );
}

/** A frame of the page drawn. */
const frame = () => new Promise(requestAnimationFrame);

/**
 * Waits until the graph is at rest: ten frames in a row with the view, the room and every shape where they were, and no colour on its way.
 * A story's picture is taken as its play ends, so each ends here.
 * @param graph The graph.
 */
export const resting = async (graph: HTMLElement) => {
  let [was, still] = ['', 0];
  while (still < 10) {
    await frame();
    const boxes = [...graph.querySelectorAll('.react-flow__viewport, .react-flow, [data-shape], [data-minimap] svg')].map((one) => {
      const { x, y, width, height } = one.getBoundingClientRect();
      return [x, y, width, height];
    });
    const now = JSON.stringify([viewIn(graph), boxes]);
    const moving = graph.getAnimations({ subtree: true }).some((one) => one instanceof CSSTransition && one.playState === 'running');
    still = now === was && !moving ? still + 1 : 0;
    was = now;
  }
};

/**
 * Where the graph's ground stands and how much it is zoomed, as its style says.
 * @param graph The graph.
 */
export const viewIn = (graph: HTMLElement) => graph.querySelector<HTMLElement>('.react-flow__viewport')!.style.transform;

/**
 * The runs and the parts to come that are lit, or that are dim, by the last four characters of their ids, in their order by name.
 * @param graph The graph.
 * @param dim Whether to name the dim ones.
 */
export const litIn = (graph: HTMLElement, dim = false) =>
  [...graph.querySelectorAll(`[data-shape][data-graph-dim="${dim}"]`)].map((one) => one.getAttribute('data-shape')!.slice(-4)).sort();

/**
 * The button of a run, by the last four characters of its id.
 * @param graph The graph.
 * @param id The id's end.
 */
export const runIn = (graph: HTMLElement, id: string) => graph.querySelector<HTMLElement>(`[data-graph-run$="${id}"]`)!;

/**
 * The run that is picked, by the last four characters of its id; null for none.
 * @param graph The graph.
 */
export const pickedIn = (graph: HTMLElement) =>
  graph.querySelector('[data-graph-run][aria-pressed="true"]')?.getAttribute('data-graph-run')?.slice(-4) ?? null;

/**
 * The graph's ground, where a press is on no run.
 * @param graph The graph.
 */
export const groundIn = (graph: HTMLElement) => graph.querySelector<HTMLElement>('.react-flow__pane')!;

/**
 * Whether an element is whole in the graph's room.
 * @param graph The graph.
 * @param one The element.
 */
export const wholeIn = (graph: HTMLElement, one: Element) => {
  const [room, box] = [graph.querySelector('.react-flow')!.getBoundingClientRect(), one.getBoundingClientRect()];
  return box.left >= room.left - 1 && box.right <= room.right + 1 && box.top >= room.top - 1 && box.bottom <= room.bottom + 1;
};

/**
 * The graph drawn in `canvas`, once its runs are in, its view is the whole of it and it is at rest.
 * @param canvas The story's own element.
 */
export const graphIn = async (canvas: HTMLElement) => {
  await waitFor(() => expect(canvas.querySelector('[data-runs-graph] [data-graph-run]')).not.toBeNull(), { timeout: 5000 });
  await document.fonts.ready;
  const graph = canvas.querySelector<HTMLElement>('[data-runs-graph]')!;
  await resting(graph);
  return graph;
};

/**
 * What a person can reach in the graph by the keyboard, but React Flow's own credit.
 * @param graph The graph.
 */
export const reachedIn = (graph: HTMLElement) =>
  [...graph.querySelectorAll('a, button, [tabindex="0"]')].filter((one) => !one.closest('[inert], .react-flow__attribution'));

/**
 * How much the graph is zoomed.
 * @param graph The graph.
 */
export const zoomOf = (graph: HTMLElement) => new DOMMatrix(getComputedStyle(graph.querySelector('.react-flow__viewport')!).transform).a;

/**
 * How large a text is drawn on the page, in pixels: its own size, scaled as its place and the zoom scale it.
 * @param text The element that holds the text.
 */
export const textIn = (text: HTMLElement) => {
  const box = text.closest<HTMLElement>('[data-run]')!;
  return (parseFloat(getComputedStyle(text).fontSize) * box.getBoundingClientRect().width) / box.offsetWidth;
};

/**
 * Whether the graph's minimap is seen.
 * @param graph The graph.
 */
export const mappedIn = (graph: HTMLElement) => graph.querySelector('[data-minimap]')!.getAttribute('data-shown') === 'true';

/**
 * The graph's runs on the page, by the last four characters of their ids: the box of the frame each is drawn in.
 * @param graph The graph.
 */
export const framesOf = (graph: HTMLElement) =>
  Object.fromEntries(
    [...graph.querySelectorAll('[data-shape]')].map((shape) => [
      shape.getAttribute('data-shape')!.slice(-4),
      (shape.querySelector('[data-cut-frame], [data-cut-tag]') ?? shape).getBoundingClientRect(),
    ]),
  );

/**
 * How far the two ends of each link stand from the drawn edges of the runs they join, in pixels, the farthest of them all.
 * @param graph The graph.
 */
export const farthestEnd = (graph: HTMLElement) => {
  const frames = framesOf(graph);
  const offs = [...graph.querySelectorAll<SVGPathElement>('[data-link] .react-flow__edge-path')].flatMap((path) => {
    const [from, to] = path
      .closest('[data-link]')!
      .getAttribute('data-link')!
      .split('>')
      .map((id) => frames[id.slice(-4)]);
    const onPage = (length: number) => path.getPointAtLength(length).matrixTransform(path.getScreenCTM()!);
    const [start, end] = [onPage(0), onPage(path.getTotalLength())];
    return [Math.abs(start.y - from.bottom), Math.abs(end.y - to.top), Math.abs(start.x - (from.left + from.right) / 2)];
  });
  return offs.length === 0 ? Infinity : Math.max(...offs);
};
