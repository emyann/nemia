import { useReactFlow } from '@xyflow/react';
import { Minus, Plus } from 'lucide-react';
import type { GraphScene } from '@/lib/runsGraph';
import type { View } from '@/lib/runsGraphPlaces';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { ink } from 'ui/facts/meaning';
import { Button, IconButton, Label } from 'ui/ds';
import { RollingCount } from 'ui/parts';

/** Each count of the graph, in its order: its word, and its figure's ink where it has a meaning. */
const FIGURES = [
  { count: 'yours', word: 'On you', hue: ink.yours },
  { count: 'alive', word: 'At work', hue: ink.alive },
  { count: 'failure', word: 'Failed', hue: ink.failure },
  { count: 'waits', word: 'Waiting', hue: '' },
  { count: 'lone', word: 'Not linked', hue: '' },
  { count: 'toCome', word: 'To come', hue: '' },
] as const;

/** How long a step of the zoom and Fit take, in milliseconds. */
const TAKES = { zoom: 200, fit: 280 } as const;

/**
 * The graph's tools: how many runs it draws in each state, those it draws none of left out, then the two steps of the zoom and Fit, which
 * is dim while the whole graph is shown (`atWhole`) and keeps the focus. `onMove` is told whether the person placed the view or gave it
 * back to the room.
 */
export function RunsGraphTools({
  counts,
  whole,
  atWhole,
  onMove,
}: {
  counts: GraphScene['counts'];
  whole: View;
  atWhole: boolean;
  onMove: (byHand: boolean) => void;
}) {
  const flow = useReactFlow();
  const still = useReducedMotion();
  const step = (way: 'zoomIn' | 'zoomOut') => () => {
    onMove(true);
    void flow[way]({ duration: still ? 0 : TAKES.zoom, interpolate: 'linear' });
  };
  const fit = () => {
    onMove(false);
    void flow.setViewport(whole, { duration: still ? 0 : TAKES.fit, interpolate: 'linear' });
  };
  return (
    <div data-graph-tools className="flex w-full flex-wrap items-center justify-between gap-x-5 gap-y-3 @5xl/page:w-auto">
      <ul aria-label="Runs on the graph" className="flex flex-wrap items-baseline gap-x-5 gap-y-1">
        {FIGURES.filter(({ count }) => counts[count] > 0).map(({ count, word, hue }) => (
          <li key={count} data-figure={count} className="flex items-baseline gap-2 whitespace-nowrap uppercase">
            <Label size="large" component="span" className={`font-mono ${hue}`}>
              <RollingCount value={counts[count]} />
            </Label>
            <Label size="medium" component="span" className="text-on-surface-variant">
              {word}
            </Label>
          </li>
        ))}
      </ul>
      <div role="group" aria-label="Zoom" className="flex shrink-0 items-center gap-2">
        <IconButton variant="outlined" size="xsmall" icon={Minus} aria-label="Zoom out" onPress={step('zoomOut')} />
        <IconButton variant="outlined" size="xsmall" icon={Plus} aria-label="Zoom in" onPress={step('zoomIn')} />
        <Button
          variant="outlined"
          size="xsmall"
          aria-disabled={atWhole || undefined}
          onPress={atWhole ? undefined : fit}
          className={atWhole ? 'border-outline-variant text-outline' : undefined}
        >
          Fit
        </Button>
      </div>
    </div>
  );
}
