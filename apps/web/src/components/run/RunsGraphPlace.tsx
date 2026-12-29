import { useContext, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import type { SceneFold, SceneRun } from '@/lib/runsGraph';
import { ACTION, isCard, LIST, shapeOf, type Place } from '@/lib/runsGraphPlaces';
import { titleOf } from '@/lib/factory';
import { CHIP_TAG } from '@/lib/nowChip';
import { nowOf, pieceWords, waitOf } from '@/lib/runWords';
import { waitActionOf } from '@/lib/waitAction';
import { ENDED, OPENS } from '@/lib/words';
import { Body, Label, Pressable, Skeleton, Tag } from 'ui/ds';
import { cutShape, CutTag, Reading } from 'ui/parts';
import { CutButton, CutFrame, MeaningTag, Run } from '../look';
import { WaitAction } from './ApproveModal';
import { dimOf, DrawnAs, Presses, type FoldParts } from './runsGraphDrawn';

/** A run's place on the graph. */
export type RunPlaceNode = Node<{ place: Place; item: SceneRun; asOf: Date }, 'run'>;

/** The place of the parts a run has still to start. */
export type FoldPlaceNode = Node<{ place: Place; fold: SceneFold }, 'fold'>;

/** The words over the runs nothing links. */
export type CaptionPlaceNode = Node<{ count: number }, 'caption'>;

/** How far the count behind a run stands over its corner, in pixels: over a picked card it is clear of the id its corner holds. */
const OUT = { rest: 10, picked: 18 } as const;

/** The cut of a run's frame by what it is drawn as, in pixels before it is scaled, which its state layer is clipped to. */
const CUT = { md: 12, sm: 9 } as const;

/** What a person hears of a run on the graph: its id's end, its title, what it does now, what it waits on, and how many are behind it. */
const nameOf = ({ id, run, unread, behind }: SceneRun) => {
  if (run === null) return `${id.slice(-4)}: could not be read, ${unread}`;
  const now = nowOf(run);
  const does = now ? [now.step, now.words.map(pieceWords).join(' ')] : [ENDED[run.outcome ?? 'succeeded'].word];
  return [`${id.slice(-4)}: ${titleOf(run)}`, ...does, behind > 0 ? `${behind} behind it` : ''].filter(Boolean).join(', ');
};

/** How many runs wait behind this one, however far, in the colour of what it does now, out of its corner. */
function Behind({ item, picked, scale }: { item: SceneRun; picked: boolean; scale: number }) {
  const { behind, source } = item;
  const tag = CHIP_TAG[source.tone === 'waits' ? 'rest' : source.tone];
  const said = `› ${behind}`;
  return (
    <span
      data-behind={behind}
      className="pointer-events-none absolute origin-top-right"
      style={{ top: -OUT[picked ? 'picked' : 'rest'] * scale, right: -OUT.rest * scale, transform: `scale(${scale})` }}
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

/**
 * The box of the shape drawn in `place`, what it holds drawn at the shape's scale and, where `inert`, reached by nothing; `over` stands
 * over it at the ground's. It is dim while something else is lit.
 */
function Shape({
  place,
  inert = false,
  over,
  children,
}: {
  place: Place;
  inert?: boolean;
  over?: (scale: number) => ReactNode;
  children: ReactNode;
}) {
  const drawn = useContext(DrawnAs);
  const { lit } = useContext(Presses);
  const { x, y, width, height, scale } = shapeOf(place, drawn);
  return (
    <>
      {ENDS}
      <div
        data-shape={place.id}
        data-graph-dim={dimOf(lit, place.id)}
        className="absolute"
        style={{ left: x - place.x, top: y - place.y, width, height }}
      >
        <div
          inert={inert}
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
 * The one action under a picked run, at its right corner: where it waits on a person, the button its waiting card holds, which opens the
 * same modal over the graph; else the way to its page. It has a ground of its own, so no link shows through it. Once the run no longer
 * waits and its button is gone, the focus it had goes to the run's.
 */
function PickAction({ item, scale }: { item: SceneRun; scale: number }) {
  const wait = item.run === null ? null : waitActionOf(waitOf(item.run));
  const holder = useRef<HTMLDivElement>(null);
  const waits = wait !== null;
  const waited = useRef(waits);
  useEffect(() => {
    const over = waited.current && !waits;
    waited.current = waits;
    if (!over) return;
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        if (document.activeElement !== document.body) return;
        holder.current?.parentElement?.querySelector<HTMLElement>('[data-graph-run]')?.focus({ preventScroll: true });
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [waits]);
  return (
    <div
      ref={holder}
      data-graph-action
      className="pointer-events-auto absolute right-0 origin-top-right"
      style={{ top: `calc(100% + ${ACTION.gap * scale}px)`, transform: `scale(${scale})` }}
    >
      <span aria-hidden="true" className="absolute inset-0 bg-background" style={{ clipPath: cutShape(12) }} />
      {wait ? (
        <WaitAction run={item} action={wait} />
      ) : (
        <CutButton to="/runs/$runId" params={{ runId: item.id }} quiet beside>
          {OPENS}
        </CutButton>
      )}
    </div>
  );
}

/**
 * A run in its place: its line, or its card once the zoom has the room or it is picked, both `Run`'s own and inert, since the whole of it
 * is one button that picks the run and lets it go; how many runs wait behind it; and, picked, its one action.
 */
export function RunPlace({ data: { place, item, asOf } }: NodeProps<RunPlaceNode>) {
  const drawn = useContext(DrawnAs);
  const { onRun } = useContext(Presses);
  const [focused, setFocused] = useState(false);
  const size = isCard(place, drawn) ? 'md' : 'sm';
  const picked = drawn.picked === item.id;
  return (
    <Shape
      place={place}
      inert
      over={(scale) => (
        <>
          <Pressable
            aria-label={nameOf(item)}
            aria-pressed={picked}
            data-graph-run={item.id}
            className="pointer-events-auto absolute inset-0 rounded-none outline-none data-focus-visible:outline-none"
            classNames={{ stateLayer: 'rounded-none [clip-path:var(--run-cut)]' }}
            style={{ '--run-cut': cutShape(CUT[size] * shapeOf(place, drawn).scale) } as CSSProperties}
            onPress={() => onRun(item.id)}
            onFocus={({ target }) => setFocused(target.matches(':focus-visible'))}
            onBlur={() => setFocused(false)}
          >
            {null}
          </Pressable>
          {item.behind > 0 && <Behind item={item} picked={picked} scale={scale} />}
          {picked && <PickAction item={item} scale={scale} />}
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

/** The parts of an open fold, one a line in their order, each with the parts it comes after; or that they are read, or why they are not. */
function PartsList({ parts, count }: { parts: FoldParts; count: number }) {
  if (parts === 'reading')
    return (
      <Reading label="Reading the parts to come…" className="flex flex-col">
        {Array.from({ length: count }, (_, at) => (
          <span key={at} className="flex items-center px-3.5" style={{ height: LIST.row }}>
            <Skeleton className="h-3 w-3/5" />
          </span>
        ))}
      </Reading>
    );
  if ('trouble' in parts)
    return (
      <Body size="medium" data-parts-trouble className="line-clamp-2 px-3.5 text-failure">
        {parts.trouble}
      </Body>
    );
  return (
    <ol className="m-0 list-none p-0">
      {parts.map(({ title, after }, at) => (
        <li key={title} data-part={at + 1} className="flex items-center gap-2.5 px-3.5" style={{ height: LIST.row }}>
          <Label size="medium" component="span" className="w-5 shrink-0 font-mono text-on-surface-variant tabular-nums">
            {at + 1}
          </Label>
          <Body size="medium" component="span" className="min-w-0 grow truncate">
            {title}
          </Body>
          {after.length > 0 && (
            <Label size="medium" component="span" className="max-w-2/5 shrink-0 truncate text-on-surface-variant">
              after {after.join(', ')}
            </Label>
          )}
        </li>
      ))}
    </ol>
  );
}

/** The parts a run has still to start, in one dashed box that says how many; a press opens it down into their titles, and closes it. */
export function FoldPlace({ data: { place, fold } }: NodeProps<FoldPlaceNode>) {
  const drawn = useContext(DrawnAs);
  const { open, parts, onFold } = useContext(Presses);
  const { width, height, scale } = shapeOf(place, drawn);
  const isOpen = open.has(fold.id);
  const said = fold.count === 1 ? '1 part to come' : `${fold.count} parts to come`;
  return (
    <Shape place={place}>
      <CutTag edge="dashed">
        <span
          data-to-come={fold.count}
          className="flex flex-col overflow-hidden bg-surface-container-low"
          style={{ width: width / scale, height: height / scale }}
        >
          <Pressable
            aria-expanded={isOpen}
            className="pointer-events-auto h-[54px] w-full shrink-0 flex-col items-start justify-center rounded-none px-3.5"
            onPress={() => onFold(fold.id)}
          >
            <Label size="small" component="span" className="text-on-surface-variant uppercase">
              Not started
            </Label>
            <Body size="medium" component="span">
              {said}
              <span className="sr-only"> of {fold.of.slice(-4)}</span> · {isOpen ? 'hide' : 'show'}
            </Body>
          </Pressable>
          {(place.open ?? 0) > 0 && <PartsList parts={parts[fold.id] ?? 'reading'} count={fold.count} />}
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
