import { useReactFlow } from '@xyflow/react';
import { Minus, Plus } from 'lucide-react';
import type { ReactNode } from 'react';
import type { GraphScene } from '@/lib/runsGraph';
import { countOn, type Light, type LightPress } from '@/lib/runsGraphLight';
import type { View } from '@/lib/runsGraphPlaces';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { ink } from 'ui/facts/meaning';
import { Button, IconButton, Label, Pressable } from 'ui/ds';
import { cn } from 'ui/ds/utils';
import { RollingCount } from 'ui/parts';

/** Each count of the runs on the graph, in its order: its word, and its figure's ink where it has a meaning. */
const FIGURES = [
  { count: 'yours', word: 'On you', hue: ink.yours },
  { count: 'alive', word: 'At work', hue: ink.alive },
  { count: 'failure', word: 'Failed', hue: ink.failure },
  { count: 'waits', word: 'Waiting', hue: '' },
  { count: 'lone', word: 'Not linked', hue: '' },
] as const;

/** How long a step of the zoom and Fit take, in milliseconds. */
const TAKES = { zoom: 200, fit: 280 } as const;

/** What a count's button says of itself to who does not see it: that it is lit, or that it is open. */
type Said = { 'aria-pressed': boolean } | { 'aria-expanded': boolean };

/** A count as a button, in its fixed place: dim at zero, where it keeps the focus and does nothing. */
function Figure({
  name,
  value,
  hue = '',
  on,
  said,
  onPress,
  children,
}: {
  name: string;
  value: number;
  hue?: string;
  on: boolean;
  said: Said;
  onPress: () => void;
  children: ReactNode;
}) {
  const none = value === 0;
  return (
    <li data-figure={name} className="flex">
      <Pressable
        {...said}
        aria-disabled={none || undefined}
        onPress={none ? undefined : onPress}
        className={cn(
          'h-8 items-center gap-2 rounded-none px-2 whitespace-nowrap uppercase',
          none && 'cursor-default text-outline',
          on && 'bg-surface-container-highest text-on-surface',
        )}
        classNames={{ stateLayer: none ? 'hidden' : undefined }}
      >
        <Label size="large" component="span" className={cn('font-mono', !none && hue)}>
          <RollingCount value={value} />
        </Label>
        <Label size="medium" component="span" className={cn(!none && !on && 'text-on-surface-variant')}>
          {children}
        </Label>
      </Pressable>
    </li>
  );
}

/**
 * The graph's tools: how many runs it draws in each state, each a button that lights them, and how many parts are to come, which opens or
 * closes them all; then the two steps of the zoom and Fit, which lets go of what is lit and shows the whole graph, and is dim, the focus
 * kept, while there is neither to do.
 * @param props.counts The runs of each count, and how many parts are to come.
 * @param props.light What is lit, null where nothing is.
 * @param props.onLight What a press on a count, or Fit, does to the light.
 * @param props.unfolded Whether every list of parts is open.
 * @param props.onUnfold What a press on the parts to come does.
 * @param props.whole The view Fit goes to.
 * @param props.atWhole Whether it is the view shown.
 * @param props.onMove Told whether the person placed the view or gave it back to the room.
 */
export function RunsGraphTools({
  counts,
  light,
  onLight,
  unfolded,
  onUnfold,
  whole,
  atWhole,
  onMove,
}: {
  counts: GraphScene['counts'];
  light: Light | null;
  onLight: (press: LightPress) => void;
  unfolded: boolean;
  onUnfold: () => void;
  whole: View;
  atWhole: boolean;
  onMove: (byHand: boolean) => void;
}) {
  const flow = useReactFlow();
  const still = useReducedMotion();
  const fitted = atWhole && light === null;
  const step = (way: 'zoomIn' | 'zoomOut') => () => {
    onMove(true);
    void flow[way]({ duration: still ? 0 : TAKES.zoom, interpolate: 'linear' });
  };
  const fit = () => {
    onLight({ kind: 'out' });
    onMove(false);
    void flow.setViewport(whole, { duration: still ? 0 : TAKES.fit, interpolate: 'linear' });
  };
  return (
    <div data-graph-tools className="flex w-full flex-wrap items-center justify-between gap-x-5 gap-y-3 @5xl/page:w-auto">
      <ul aria-label="Runs on the graph" className="-mx-2 flex flex-wrap items-center gap-x-1 gap-y-1">
        {FIGURES.map(({ count, word, hue }) => {
          const [ids, on] = [counts[count], countOn(light, count, counts[count])];
          return (
            <Figure
              key={count}
              name={count}
              value={ids.length}
              hue={hue}
              on={on}
              said={{ 'aria-pressed': on }}
              onPress={() => onLight({ kind: 'count', count, ids })}
            >
              {word}
            </Figure>
          );
        })}
        <Figure name="toCome" value={counts.toCome} on={unfolded} said={{ 'aria-expanded': unfolded }} onPress={onUnfold}>
          To come
        </Figure>
      </ul>
      <div role="group" aria-label="Zoom" className="flex shrink-0 items-center gap-2">
        <IconButton variant="outlined" size="xsmall" icon={Minus} aria-label="Zoom out" onPress={step('zoomOut')} />
        <IconButton variant="outlined" size="xsmall" icon={Plus} aria-label="Zoom in" onPress={step('zoomIn')} />
        <Button
          variant="outlined"
          size="xsmall"
          aria-disabled={fitted || undefined}
          onPress={fitted ? undefined : fit}
          className={fitted ? 'border-outline-variant text-outline' : undefined}
        >
          Fit
        </Button>
      </div>
    </div>
  );
}
