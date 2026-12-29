import { useEffect, useLayoutEffect, useRef, useState, type FocusEvent, type KeyboardEvent, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import {
  Background,
  BackgroundVariant,
  MiniMap,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  useStore,
  type Node,
} from '@xyflow/react';
import type { GraphScene } from '@/lib/runsGraph';
import {
  broughtView,
  CARD_FROM,
  inRoom,
  isCard,
  openedPlaces,
  pickedWideOf,
  placesOf,
  roomOf,
  rowScale,
  sameView,
  shapeOf,
  wholeView,
  ZOOM,
  type Place,
  type PlaceNode,
  type Places,
  type Room,
  zoomedAt,
} from '@/lib/runsGraphPlaces';
import { markHeightOf } from '@/lib/graphMark';
import { useFrameSize } from '@/lib/useFrameSize';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { paint } from 'ui/facts/meaning';
import { Body } from 'ui/ds';
import { cn } from 'ui/ds/utils';
import { DrawnAs, Presses, type FoldParts } from './runsGraphDrawn';
import { RunsGraphLegend, RunsGraphLink, type RunsGraphEdge } from './RunsGraphLink';
import { CaptionPlace, FoldPlace, RunPlace, type CaptionPlaceNode, type FoldPlaceNode, type RunPlaceNode } from './RunsGraphPlace';
import { RunsGraphTools } from './RunsGraphTools';
import { useGraphLight, type Placed } from './useGraphLight';
import { useOpened } from './useOpened';

/** The graph's places for React Flow, one object for the module's life. */
const nodeTypes = { run: RunPlace, fold: FoldPlace, caption: CaptionPlace };
/** The graph's links for React Flow, one object for the module's life. */
const edgeTypes = { link: RunsGraphLink };

/**
 * The narrowest room, in pixels, whose foot holds the legend and the minimap side by side; under it the legend stands below the graph. The
 * stylesheet moves it there by the same width (`LEGEND_STANDS`), so the room is measured once with the legend already in its place.
 */
const LEGEND_OVER = 920;
/** The legend's place by its container's width, whose figure is `LEGEND_OVER`. */
const LEGEND_STANDS =
  '@min-[920px]/graph:pointer-events-none @min-[920px]/graph:absolute @min-[920px]/graph:bottom-3 @min-[920px]/graph:left-0';

/** The minimap's size in pixels, over the graph and, in a narrower room, beside the legend under it, where it covers no run. */
const MAP = { over: { width: 188, height: 118 }, under: { width: 112, height: 72 } } as const;

/** The room kept at the graph's foot, in pixels, with the legend over it and without. */
const FOOT = { over: 72, under: 24 } as const;

/** In milliseconds, how long the words that say how to zoom stay, and the moves take to a run the keyboard reaches and to a list opened. */
const [HINT_STAYS, FOCUS_TAKES, UNFOLD_TAKES] = [1600, 200, 280];

/** What comes and goes over the graph without moving anything: it fades, or is there at once under reduced motion. */
const FADES =
  'transition-[opacity,visibility] duration-200 motion-reduce:transition-none data-[shown=false]:invisible data-[shown=false]:opacity-0';

/** A place's fill on the minimap, by the tone of its run. */
const ON_MAP = {
  yours: paint.yours,
  alive: paint.alive,
  failure: paint.failure,
  waits: 'var(--md-sys-color-on-surface-variant)',
  rest: 'var(--md-sys-color-outline)',
};

/** How far a pointer may slip between its press and its release and still press, in pixels: past it, it drags. */
const SLIP = 4;

/** What React Flow is told once: it drags, picks and types at nothing, a press being the graph's own, and a plain wheel is the page's. */
const STILL = {
  minZoom: ZOOM.least,
  maxZoom: ZOOM.most,
  nodesDraggable: false,
  nodesConnectable: false,
  nodesFocusable: false,
  edgesFocusable: false,
  elementsSelectable: false,
  disableKeyboardA11y: true,
  zoomOnScroll: false,
  zoomOnDoubleClick: false,
  preventScrolling: false,
  deleteKeyCode: null,
  selectionKeyCode: null,
  paneClickDistance: SLIP,
  multiSelectionKeyCode: null,
  panActivationKeyCode: null,
  zoomActivationKeyCode: null,
  colorMode: 'system',
} as const;

/** A node of the graph. */
type GraphNode = RunPlaceNode | FoldPlaceNode | CaptionPlaceNode;

/** The fill of a node on the minimap. */
const mapFill = (node: Node) => {
  const { type, data } = node as GraphNode;
  if (type === 'run') return ON_MAP[data.item.source.tone];
  return type === 'fold' ? 'var(--md-sys-color-outline-variant)' : 'transparent';
};

/** What React Flow is told of a place: where it is, its size, and where its links would end, none of it measured from the page. */
const standing = ({ x, y, width, height }: Pick<Place, 'x' | 'y' | 'width' | 'height'>) => ({
  position: { x, y },
  width,
  height,
  handles: [
    { type: 'target' as const, position: Position.Top, x: width / 2, y: 0 },
    { type: 'source' as const, position: Position.Bottom, x: width / 2, y: height },
  ],
});

/**
 * The scene laid out as React Flow's nodes, top to bottom then left to right, which the Tab key follows, the one picked over the others;
 * and its edges.
 */
function flowOf(scene: GraphScene, laid: Places, asOf: Date, picked: string | null) {
  const runs = new Map(scene.runs.map((item) => [item.id, item]));
  const folds = new Map(scene.folds.map((fold) => [fold.id, fold]));
  const nodes = laid.places.flatMap<GraphNode>((place) => {
    const [item, fold] = [runs.get(place.id), folds.get(place.id)];
    const zIndex = place.id === picked ? 1 : 0;
    if (item) return [{ id: place.id, type: 'run', ...standing(place), zIndex, data: { place, item, asOf } }];
    return fold ? [{ id: place.id, type: 'fold', ...standing(roomOf(place)), data: { place, fold } }] : [];
  });
  if (laid.caption) nodes.push({ id: 'not-linked', type: 'caption', ...standing(laid.caption), data: { count: scene.counts.lone.length } });
  const edges: RunsGraphEdge[] = scene.links.map((link) => ({
    id: link.id,
    type: 'link',
    source: link.from,
    target: link.to,
    data: { link, laid },
  }));
  return { nodes, edges };
}

/** The scene's places, laid out again only when what it draws or how it is linked changes, never when a run moves on. */
function useLaid(scene: GraphScene) {
  const nodes: PlaceNode[] = [
    ...scene.runs.map(({ id, run, source }) =>
      run === null || source.over ? { id, kind: 'row' as const } : { id, kind: 'open' as const, mark: markHeightOf(run, 's') },
    ),
    ...scene.folds.map(({ id, count }) => ({ id, kind: 'fold' as const, rows: count })),
  ];
  const links = scene.links.map(({ id, from, to }) => ({ id, from, to }));
  const shape = JSON.stringify({ nodes, links });
  const [kept, setKept] = useState(() => ({ shape, laid: placesOf(nodes, links) }));
  if (kept.shape === shape) return kept.laid;
  const laid = placesOf(nodes, links);
  setKept({ shape, laid });
  return laid;
}

/** Whether an event is on the minimap. */
const onMap = (event: Event) => (event.target as Element).closest('[data-minimap]') !== null;

/** How far a wheel zooms for each unit it says it turned: a pixel, a line or a page. */
const WHEEL = [0.002, 0.05, 1] as const;

/**
 * What the wheel and the fingers do on the graph, heard before React Flow: a plain wheel scrolls the page and shows how to zoom for a
 * moment, one finger scrolls the page but on the minimap, which it drags, and Ctrl or Cmd and the wheel over the minimap does nothing.
 * Whether the words are shown.
 */
function useGestures(box: RefObject<HTMLDivElement | null>) {
  const [hinted, setHinted] = useState(false);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let leaves: ReturnType<typeof setTimeout> | undefined;
    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey || event.metaKey) {
        if (!onMap(event)) return;
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      setHinted(true);
      clearTimeout(leaves);
      leaves = setTimeout(() => setHinted(false), HINT_STAYS);
    };
    const onTouch = (event: TouchEvent) => {
      if (event.touches.length < 2 && !onMap(event)) event.stopPropagation();
    };
    el.addEventListener('wheel', onWheel, { capture: true, passive: false });
    el.addEventListener('touchstart', onTouch, { capture: true, passive: true });
    return () => {
      clearTimeout(leaves);
      el.removeEventListener('wheel', onWheel, { capture: true });
      el.removeEventListener('touchstart', onTouch, { capture: true });
    };
  }, [box]);
  return hinted;
}

/**
 * The view of the graph in its room: the whole of it, taken again as the graph or its room changes while `placedRef` says so, what the zoom
 * draws, whether the view is the whole's own, and whether all of the graph is seen. Cmd and the wheel over `box` zoom here, since React
 * Flow leaves a wheel to the page unless Ctrl is held.
 */
function useView(laid: Places, room: Room, box: RefObject<HTMLDivElement | null>, placedRef: RefObject<Placed>) {
  const flow = useReactFlow();
  const { x, y, zoom } = wholeView(laid, room);
  const card = useStore((state) => state.transform[2] >= CARD_FROM);
  const scale = useStore((state) => rowScale(state.transform[2]));
  const atWhole = useStore(({ transform: [left, top, zoomed] }) => sameView({ x: left, y: top, zoom: zoomed }, { x, y, zoom }));
  const allShown = useStore(({ transform: [left, top, zoomed] }) =>
    inRoom({ x: 0, y: 0, width: laid.width, height: laid.height }, { x: left, y: top, zoom: zoomed }, room),
  );
  useLayoutEffect(() => {
    if (placedRef.current === 'whole') void flow.setViewport({ x, y, zoom });
  }, [flow, placedRef, x, y, zoom]);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const onWheel = (event: WheelEvent) => {
      if (!event.metaKey || event.ctrlKey) return;
      event.preventDefault();
      const { left, top } = el.getBoundingClientRect();
      const by = 2 ** (-event.deltaY * (WHEEL[event.deltaMode] ?? WHEEL[0]));
      placedRef.current = 'hand';
      void flow.setViewport(zoomedAt(flow.getViewport(), by, { x: event.clientX - left, y: event.clientY - top }));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [box, flow, placedRef]);
  return { whole: { x, y, zoom }, card, scale, atWhole, allShown };
}

/** The minimap, seen while some of the graph is out of the room, whose drag moves the view. */
function GraphMap({ shown, size, onDrag }: { shown: boolean; size: (typeof MAP)[keyof typeof MAP]; onDrag: () => void }) {
  return (
    <div
      aria-hidden="true"
      data-minimap
      data-shown={shown}
      className={cn(FADES, '[&_svg]:touch-none')}
      onPointerMove={(event) => {
        if (event.buttons > 0) onDrag();
      }}
    >
      <MiniMap pannable ariaLabel="" nodeColor={mapFill} nodeBorderRadius={0} style={size === MAP.under ? { ...size, margin: 0 } : size} />
    </div>
  );
}

/** What the graph is drawn from, whose room is known or not: its scene, its tools' place, and which lists of parts are open. */
type Drawing = {
  scene: GraphScene;
  asOf: Date;
  /** The page's place for the graph's tools. */
  tools: Element | null;
  /** The folds whose lists are open. */
  unfolded: ReadonlySet<string>;
  /** The parts of each fold that was opened, by the fold's id. */
  parts: Readonly<Record<string, FoldParts>>;
  /** Told the folds that are open after a press. */
  onUnfold: (open: ReadonlySet<string>) => void;
};

/**
 * What a press on a fold and on the parts to come does: one opens or closes its list, the other every list, or closes them where all are.
 * A list opened out of a view the person placed is brought into the room at the same zoom; the whole graph's view follows by itself.
 */
function useUnfold({ scene, unfolded, onUnfold }: Drawing, laid: Places, room: Room, placedRef: RefObject<Placed>) {
  const flow = useReactFlow();
  const still = useReducedMotion();
  const ids = scene.folds.map((fold) => fold.id);
  const all = ids.length > 0 && ids.every((id) => unfolded.has(id));
  const turn = (next: readonly string[]) => {
    const come = next.filter((id) => !unfolded.has(id));
    onUnfold(new Set(next));
    if (come.length === 0 || placedRef.current === 'whole') return;
    const opened = openedPlaces(laid, Object.fromEntries(next.map((id) => [id, 1])));
    const place = opened.places.find((one) => one.id === come[0]);
    if (!place || inRoom(roomOf(place), flow.getViewport(), { ...room, height: room.height - room.foot })) return;
    const view = broughtView(roomOf(place), flow.getViewport(), room);
    void flow.setViewport(view, { duration: still ? 0 : UNFOLD_TAKES, interpolate: 'linear' });
  };
  return {
    all,
    onFold: (id: string) =>
      turn(unfolded.has(id) ? ids.filter((one) => one !== id && unfolded.has(one)) : ids.filter((one) => one === id || unfolded.has(one))),
    onAll: () => turn(all ? [] : ids),
  };
}

/** Whether the focus is on the action under the picked run. */
const onAction = () => document.activeElement?.closest('[data-graph-action]') != null;

/**
 * Tells every press under way that it is one no more, as the browser does once it takes a finger to scroll: the view moved under it, and
 * React Aria would press what the drag began on 80 milliseconds after it, since the click it waits for is held back.
 */
const callOffPress = () => document.dispatchEvent(new PointerEvent('pointercancel'));

/**
 * The graph in a room whose size is known: the whole of it shown until a person moves the view or lights something, and again on Fit. In a
 * narrow room the minimap is drawn in `under`, a place under the graph.
 */
function InRoom({ room, box, under, ...drawing }: Drawing & { room: Room; box: RefObject<HTMLDivElement | null>; under: Element | null }) {
  const { scene, asOf, tools, unfolded, parts } = drawing;
  const flow = useReactFlow();
  const still = useReducedMotion();
  const placedRef = useRef<Placed>('whole');
  const closed = useLaid(scene);
  const laid = openedPlaces(closed, useOpened(unfolded));
  const settled = openedPlaces(closed, Object.fromEntries([...unfolded].map((id) => [id, 1])));
  const downRef = useRef({ x: 0, y: 0 });
  const { whole, card, scale, atWhole, allShown } = useView(laid, room, box, placedRef);
  const { light, lit, picked, press } = useGraphLight(scene, settled, room, placedRef);
  const { all, onFold, onAll } = useUnfold(drawing, closed, room, placedRef);
  const { nodes, edges } = flowOf(scene, laid, asOf, picked);
  const drawn = { card, scale, picked, pickedWide: pickedWideOf(room) };
  const byHand = (moved: boolean) => {
    placedRef.current = moved ? 'hand' : 'whole';
  };
  const reached = ({ target }: FocusEvent) => {
    const place = laid.places.find((one) => one.id === target.getAttribute('data-graph-run'));
    if (!place || !target.matches(':focus-visible')) return;
    if (inRoom(isCard(place, drawn) ? shapeOf(place, drawn) : place, flow.getViewport(), room)) return;
    byHand(true);
    const middle = [place.x + place.width / 2, place.y + place.height / 2] as const;
    void flow.setCenter(...middle, { zoom: flow.getZoom(), duration: still ? 0 : FOCUS_TAKES, interpolate: 'linear' });
  };
  const letGo = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== 'Escape' || light === null || !event.currentTarget.contains(event.target as Element)) return;
    if (onAction()) event.currentTarget.querySelector<HTMLElement>('[data-graph-run][aria-pressed="true"]')?.focus({ preventScroll: true });
    press({ kind: 'out' });
  };
  const over = room.width >= LEGEND_OVER;
  const map = <GraphMap shown={!allShown} size={over ? MAP.over : MAP.under} onDrag={() => byHand(true)} />;
  return (
    <DrawnAs.Provider value={drawn}>
      <Presses.Provider value={{ lit, open: unfolded, parts, onRun: (id) => press({ kind: 'run', id }), onFold }}>
        <div onFocus={reached} data-card={card} className="absolute inset-0">
          <ReactFlow
            {...STILL}
            id="runs-graph"
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            defaultViewport={whole}
            onMove={(event) => {
              if (!event) return;
              byHand(true);
              const { x, y } = downRef.current;
              if (!('clientX' in event) || Math.hypot(event.clientX - x, event.clientY - y) > SLIP) callOffPress();
            }}
            onPointerDownCapture={({ clientX, clientY }) => {
              downRef.current = { x: clientX, y: clientY };
            }}
            onKeyDown={letGo}
            onPaneClick={() => press({ kind: 'out' })}
            className="[&_.react-flow\_\_pane]:touch-pan-x [&_.react-flow\_\_pane]:touch-pan-y"
          >
            <Background variant={BackgroundVariant.Lines} gap={240} lineWidth={0.5} color="var(--md-sys-color-surface-container-high)" />
            {over && map}
          </ReactFlow>
        </div>
      </Presses.Provider>
      {!over && under && createPortal(map, under)}
      {tools &&
        createPortal(
          <RunsGraphTools
            counts={scene.counts}
            light={light}
            onLight={press}
            unfolded={all}
            onUnfold={onAll}
            whole={whole}
            atWhole={atWhole}
            onMove={byHand}
          />,
          tools,
        )}
    </DrawnAs.Provider>
  );
}

/** How to zoom, said over the graph for a moment after a plain wheel; it takes no pointer. */
function ZoomHint({ shown }: { shown: boolean }) {
  return (
    <Body
      size="medium"
      component="div"
      aria-hidden="true"
      data-zoom-hint
      data-shown={shown}
      className={cn(
        'pointer-events-none absolute inset-x-0 top-6 mx-auto w-fit bg-inverse-surface px-3 py-1.5 text-inverse-on-surface',
        FADES,
      )}
    >
      Ctrl + scroll to zoom
    </Body>
  );
}

/**
 * The graph of the runs in flight, filling the height it is given and never under 26rem: a run a place, the links between them, and what
 * each line says. A press on a run picks it: its card opens where it stands, its chain stays lit, and one action stands under it. One
 * finger and a plain wheel scroll the page past it; Ctrl or Cmd and the wheel, a pinch and the tools zoom it. Its tools are drawn in
 * `tools`, a place of the page's own.
 * @param drawing What it draws, its tools' place, and which lists of parts are open.
 */
export function RunsGraphCanvas(drawing: Drawing) {
  const box = useRef<HTMLDivElement>(null);
  const [under, setUnder] = useState<HTMLElement | null>(null);
  const { width, height } = useFrameSize(box, true);
  const hinted = useGestures(box);
  const foot = width >= LEGEND_OVER ? FOOT.over : FOOT.under;
  return (
    <div data-runs-graph className="@container/graph relative flex flex-1 flex-col gap-3">
      <div ref={box} className="relative min-h-[26rem] flex-1 overflow-hidden">
        {width > 0 && height > 0 && (
          <ReactFlowProvider>
            <InRoom {...drawing} box={box} under={under} room={{ width, height, foot }} />
          </ReactFlowProvider>
        )}
        <ZoomHint shown={hinted} />
      </div>
      <div className={cn('flex items-end gap-3', LEGEND_STANDS)}>
        <RunsGraphLegend className="flex min-w-0 grow flex-wrap gap-x-5 gap-y-1.5 bg-surface-container-low px-3 py-2" />
        <div ref={setUnder} className="relative shrink-0 @min-[920px]/graph:hidden" style={MAP.under} />
      </div>
    </div>
  );
}
