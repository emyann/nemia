import { useEffect, useLayoutEffect, useRef, useState, type FocusEvent, type RefObject } from 'react';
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
  CARD_FROM,
  inRoom,
  placesOf,
  rowScale,
  sameView,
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
import { DrawnAs } from './runsGraphDrawn';
import { RunsGraphLegend, RunsGraphLink, type RunsGraphEdge } from './RunsGraphLink';
import { CaptionPlace, FoldPlace, RunPlace, type CaptionPlaceNode, type FoldPlaceNode, type RunPlaceNode } from './RunsGraphPlace';
import { RunsGraphTools } from './RunsGraphTools';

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

/** The room kept at the graph's foot, in pixels, with the legend over it and without. */
const FOOT = { over: 72, under: 24 } as const;

/** How long the words that say how to zoom stay, in milliseconds, and the move to a run the keyboard reaches takes. */
const [HINT_STAYS, FOCUS_TAKES] = [1600, 200];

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

/** What React Flow is told once: nothing on the graph is dragged, picked or typed at, and a plain wheel is the page's. */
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

/** The scene laid out as React Flow's nodes, top to bottom then left to right, which the Tab key follows, and its edges. */
function flowOf(scene: GraphScene, laid: Places, asOf: Date) {
  const runs = new Map(scene.runs.map((item) => [item.id, item]));
  const folds = new Map(scene.folds.map((fold) => [fold.id, fold]));
  const nodes = laid.places.flatMap<GraphNode>((place) => {
    const [item, fold] = [runs.get(place.id), folds.get(place.id)];
    if (item) return [{ id: place.id, type: 'run', ...standing(place), data: { place, item, asOf } }];
    return fold ? [{ id: place.id, type: 'fold', ...standing(place), data: { place, fold } }] : [];
  });
  if (laid.caption) nodes.push({ id: 'not-linked', type: 'caption', ...standing(laid.caption), data: { count: scene.counts.lone } });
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
    ...scene.folds.map(({ id }) => ({ id, kind: 'fold' as const })),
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
 * The view of the graph in its room: the whole of it, taken again as the graph or its room changes until a person places the view
 * (`byHand`, which `placed` writes), what the zoom draws, whether the view is the whole's own, and whether all of the graph is seen. Cmd
 * and the wheel over `box` zoom here, since React Flow leaves a wheel to the page unless Ctrl is held.
 */
function useView(laid: Places, room: Room, box: RefObject<HTMLDivElement | null>) {
  const flow = useReactFlow();
  const byHand = useRef(false);
  const { x, y, zoom } = wholeView(laid, room);
  const card = useStore((state) => state.transform[2] >= CARD_FROM);
  const scale = useStore((state) => rowScale(state.transform[2]));
  const atWhole = useStore(({ transform: [left, top, zoomed] }) => sameView({ x: left, y: top, zoom: zoomed }, { x, y, zoom }));
  const allShown = useStore(({ transform: [left, top, zoomed] }) =>
    inRoom({ x: 0, y: 0, width: laid.width, height: laid.height }, { x: left, y: top, zoom: zoomed }, room),
  );
  useLayoutEffect(() => {
    if (!byHand.current) void flow.setViewport({ x, y, zoom });
  }, [flow, x, y, zoom]);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const onWheel = (event: WheelEvent) => {
      if (!event.metaKey || event.ctrlKey) return;
      event.preventDefault();
      const { left, top } = el.getBoundingClientRect();
      const by = 2 ** (-event.deltaY * (WHEEL[event.deltaMode] ?? WHEEL[0]));
      byHand.current = true;
      void flow.setViewport(zoomedAt(flow.getViewport(), by, { x: event.clientX - left, y: event.clientY - top }));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [box, flow]);
  const placed = (moved: boolean) => {
    byHand.current = moved;
  };
  return { whole: { x, y, zoom }, drawn: { card, scale }, atWhole, allShown, placed };
}

/** The minimap, seen while some of the graph is out of the room, whose drag moves the view. */
function GraphMap({ shown, width, onDrag }: { shown: boolean; width: number; onDrag: () => void }) {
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
      <MiniMap
        pannable
        ariaLabel=""
        nodeColor={mapFill}
        nodeBorderRadius={0}
        style={width >= LEGEND_OVER ? { width: 188, height: 118 } : { width: 112, height: 72 }}
      />
    </div>
  );
}

/** The graph in a room whose size is known: the whole of it shown until a person moves the view, and again on Fit. */
function InRoom({
  scene,
  asOf,
  tools,
  room,
  box,
}: {
  scene: GraphScene;
  asOf: Date;
  tools: Element | null;
  room: Room;
  box: RefObject<HTMLDivElement | null>;
}) {
  const flow = useReactFlow();
  const still = useReducedMotion();
  const laid = useLaid(scene);
  const { nodes, edges } = flowOf(scene, laid, asOf);
  const { whole, drawn, atWhole, allShown, placed } = useView(laid, room, box);
  const reached = ({ target }: FocusEvent) => {
    const place = laid.places.find((one) => one.id === target.getAttribute('data-graph-run'));
    if (!place || !target.matches(':focus-visible') || inRoom(place, flow.getViewport(), room)) return;
    placed(true);
    const middle = [place.x + place.width / 2, place.y + place.height / 2] as const;
    void flow.setCenter(...middle, { zoom: flow.getZoom(), duration: still ? 0 : FOCUS_TAKES, interpolate: 'linear' });
  };
  return (
    <DrawnAs.Provider value={drawn}>
      <div onFocus={reached} data-card={drawn.card} className="absolute inset-0">
        <ReactFlow
          {...STILL}
          id="runs-graph"
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          defaultViewport={whole}
          onMove={(event) => {
            if (event) placed(true);
          }}
          className="[&_.react-flow\_\_pane]:touch-pan-x [&_.react-flow\_\_pane]:touch-pan-y"
        >
          <Background variant={BackgroundVariant.Lines} gap={240} lineWidth={0.5} color="var(--md-sys-color-surface-container-high)" />
          <GraphMap shown={!allShown} width={room.width} onDrag={() => placed(true)} />
        </ReactFlow>
      </div>
      {tools && createPortal(<RunsGraphTools counts={scene.counts} whole={whole} atWhole={atWhole} onMove={placed} />, tools)}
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
 * each line says. One finger and a plain wheel scroll the page past it; Ctrl or Cmd and the wheel, a pinch and the tools zoom it. Its
 * tools are drawn in `tools`, a place of the page's own.
 */
export function RunsGraphCanvas({ scene, asOf, tools }: { scene: GraphScene; asOf: Date; tools: Element | null }) {
  const box = useRef<HTMLDivElement>(null);
  const { width, height } = useFrameSize(box, true);
  const hinted = useGestures(box);
  const foot = width >= LEGEND_OVER ? FOOT.over : FOOT.under;
  return (
    <div data-runs-graph className="@container/graph relative flex flex-1 flex-col gap-3">
      <div ref={box} className="relative min-h-[26rem] flex-1 overflow-hidden">
        {width > 0 && height > 0 && (
          <ReactFlowProvider>
            <InRoom box={box} scene={scene} asOf={asOf} tools={tools} room={{ width, height, foot }} />
          </ReactFlowProvider>
        )}
        <ZoomHint shown={hinted} />
      </div>
      <RunsGraphLegend className={cn('flex flex-wrap gap-x-5 gap-y-1.5 bg-surface-container-low px-3 py-2', LEGEND_STANDS)} />
    </div>
  );
}
