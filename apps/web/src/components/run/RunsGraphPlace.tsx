import { useContext, useState, type ReactNode } from 'react';
import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import type { SceneFold, SceneRun } from '@/lib/runsGraph';
import { shapeOf, type Place } from '@/lib/runsGraphPlaces';
import { titleOf } from '@/lib/factory';
import { CHIP_TAG } from '@/lib/nowChip';
import { nowOf, pieceWords } from '@/lib/runWords';
import { ENDED } from '@/lib/words';
import { Body, Label, Tag } from 'ui/ds';
import { CutTag } from 'ui/parts';
import { CutFrame, MeaningTag, RouteLink, Run } from '../look';
import { DrawnAs } from './runsGraphDrawn';

/** A run's place on the graph. */
export type RunPlaceNode = Node<{ place: Place; item: SceneRun; asOf: Date }, 'run'>;

/** The place of the parts a run has still to start. */
export type FoldPlaceNode = Node<{ place: Place; fold: SceneFold }, 'fold'>;

/** The words over the runs nothing links. */
export type CaptionPlaceNode = Node<{ count: number }, 'caption'>;

/** How far the count behind a run stands out of its corner, in pixels. */
const OUT = 10;

/** What a person hears of a run on the graph: its id's end, its title, what it does now, what it waits on, and how many are behind it. */
const nameOf = ({ id, run, unread, behind }: SceneRun) => {
  if (run === null) return `${id.slice(-4)}: could not be read, ${unread}`;
  const now = nowOf(run);
  const does = now ? [now.step, now.words.map(pieceWords).join(' ')] : [ENDED[run.outcome ?? 'succeeded'].word];
  return [`${id.slice(-4)}: ${titleOf(run)}`, ...does, behind > 0 ? `${behind} behind it` : ''].filter(Boolean).join(', ');
};

/** How many runs wait behind this one, however far, in the colour of what it does now, out of its corner. */
function Behind({ count, tone, scale }: { count: number; tone: SceneRun['source']['tone']; scale: number }) {
  const tag = CHIP_TAG[tone === 'waits' ? 'rest' : tone];
  const said = `› ${count}`;
  return (
    <span
      data-behind={count}
      className="pointer-events-none absolute origin-top-right"
      style={{ top: -OUT * scale, right: -OUT * scale, transform: `scale(${scale})` }}
    >
      <CutTag>
        {tag.color === 'alive' ? (
          <MeaningTag hue="alive" form="filled" className="h-5 px-1.5">
            {said}
          </MeaningTag>
        ) : (
          <Tag variant="filled" color={tag.color} className="h-5 px-1.5">
            {said}
          </Tag>
        )}
      </CutTag>
    </span>
  );
}

/** A run that could not be read, as a row: its id, and why. */
function Unread({ id, why }: { id: string; why: string | null }) {
  return (
    <CutFrame size={9} fill className="h-full">
      <span data-run={id} className="flex h-full items-center gap-2.5 pr-4 pl-3">
        <Body size="medium" component="span" className="font-mono text-on-surface-variant">
          {id.slice(-4)}
        </Body>
        <Body size="medium" component="span" className="min-w-0 truncate text-failure">
          {why}
        </Body>
      </span>
    </CutFrame>
  );
}

/** Where React Flow is told a link leaves a place and reaches it, which it draws none without; the link's own line ends on the shape. */
const ENDS = (
  <>
    <Handle type="target" position={Position.Top} isConnectable={false} className="invisible" />
    <Handle type="source" position={Position.Bottom} isConnectable={false} className="invisible" />
  </>
);

/** The box of the shape the zoom draws in `place`, what it holds drawn at the shape's scale; `over` stands over it at the ground's. */
function Shape({ place, over, children }: { place: Place; over?: (scale: number) => ReactNode; children: ReactNode }) {
  const drawn = useContext(DrawnAs);
  const { x, y, width, height, scale } = shapeOf(place, drawn);
  return (
    <>
      {ENDS}
      <div data-shape={place.id} className="absolute" style={{ left: x - place.x, top: y - place.y, width, height }}>
        <div
          inert
          className="absolute top-0 left-0 origin-top-left"
          style={{ width: width / scale, height: height / scale, transform: `scale(${scale})` }}
        >
          {children}
        </div>
        {over?.(drawn.scale)}
      </div>
    </>
  );
}

/**
 * A run in its place: its line, or its card once the zoom has the room, both `Run`'s own and inert, since the whole of it is one link to
 * the run's page; and how many runs wait behind it.
 */
export function RunPlace({ data: { place, item, asOf } }: NodeProps<RunPlaceNode>) {
  const { card } = useContext(DrawnAs);
  const [focused, setFocused] = useState(false);
  const size = card && place.kind === 'open' ? 'md' : 'sm';
  return (
    <Shape
      place={place}
      over={(scale) => (
        <>
          <RouteLink
            to="/runs/$runId"
            params={{ runId: item.id }}
            aria-label={nameOf(item)}
            data-graph-run={item.id}
            className="pointer-events-auto absolute inset-0 outline-none"
            onFocus={({ target }) => setFocused(target.matches(':focus-visible'))}
            onBlur={() => setFocused(false)}
          />
          {item.behind > 0 && <Behind count={item.behind} tone={item.source.tone} scale={scale} />}
        </>
      )}
    >
      {item.run === null ? (
        <Unread id={item.id} why={item.unread} />
      ) : (
        <Run run={item.run} size={size} asOf={asOf} fill ringed={focused ? 'focus' : undefined} />
      )}
    </Shape>
  );
}

/** The parts a run has still to start, in one dashed box that says how many. */
export function FoldPlace({ data: { place, fold } }: NodeProps<FoldPlaceNode>) {
  const { scale } = useContext(DrawnAs);
  return (
    <Shape place={place}>
      <CutTag edge="dashed">
        <span
          data-to-come={fold.count}
          className="flex h-[54px] flex-col justify-center bg-surface-container-low px-3.5"
          style={{ width: place.width / scale }}
        >
          <Label size="small" component="span" className="text-on-surface-variant uppercase">
            Not started
          </Label>
          <Body size="medium" component="span">
            {fold.count === 1 ? '1 part to come' : `${fold.count} parts to come`}
          </Body>
        </span>
      </CutTag>
    </Shape>
  );
}

/** What stands over the runs nothing links: how many they are. */
export function CaptionPlace({ data: { count } }: NodeProps<CaptionPlaceNode>) {
  const { scale } = useContext(DrawnAs);
  return (
    <span className="absolute bottom-5 left-0 origin-bottom-left whitespace-nowrap uppercase" style={{ transform: `scale(${scale})` }}>
      <Label size="medium" component="span">
        {count} not linked
      </Label>
    </span>
  );
}
