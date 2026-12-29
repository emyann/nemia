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

/**
 * The graph drawn in `canvas`, once its runs are in and its view is the whole of it.
 * @param canvas The story's own element.
 */
export const graphIn = async (canvas: HTMLElement) => {
  await waitFor(() => expect(canvas.querySelector('[data-runs-graph] [data-graph-run]')).not.toBeNull(), { timeout: 5000 });
  await document.fonts.ready;
  return canvas.querySelector<HTMLElement>('[data-runs-graph]')!;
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
