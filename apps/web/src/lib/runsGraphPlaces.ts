/**
 * Where everything on the graph of the runs in flight stands: each run's place, a fixed box laid out by dagre top to bottom and never
 * placed by hand; what the zoom draws in it, a row or a card; where a link's two ends are; and the view that shows the whole graph.
 *
 * Every size here is known and none is measured from a page: a card is drawn to fill its place exactly and a row has one height, so a
 * link's ends are worked out from the zoom in the same render as the shapes they stand on. Pure.
 */
import { Graph, layout } from '@dagrejs/dagre';
import type { GraphLink } from './runsGraph.ts';
import { pathOf } from './machine.ts';

type Point = { readonly x: number; readonly y: number };

/** A box on the graph's ground: its top-left corner and its size. */
type Box = Point & { readonly width: number; readonly height: number };

/**
 * What a place holds: an open run, a row that never becomes a card (a run that is over or does not read), or parts to come.
 * @public A glossary row's type.
 */
export type PlaceKind = 'open' | 'row' | 'fold';

/** A run's or a fold's place. */
export type Place = Box & { readonly id: string; readonly kind: PlaceKind };

/** The graph's layout: places top to bottom then left to right, the caption over the runs nothing links, each link's bends, its size. */
export type Places = {
  readonly places: readonly Place[];
  readonly caption: Box | null;
  readonly bends: Readonly<Record<string, readonly Point[]>>;
  readonly width: number;
  readonly height: number;
};

/** How wide every place is. */
const WIDTH = 760;

/** What the graph is laid out from: an id, what stands there, and for an open run how tall its steps' graph is drawn on its card. */
export type PlaceNode = Pick<Place, 'id' | 'kind'> & { readonly mark?: number };

/** How tall each kind of place is but for an open run's graph. */
const HEIGHT: Record<PlaceKind, number> = { open: 0, row: 84, fold: 128 };

/** How tall a card is at its tallest but for its steps' graph, before it is scaled: a title of two lines, a condition, and the rest. */
const CARD_WORDS = 158;

/** How tall what a place draws is before it is scaled: a row, and the box of parts to come. */
const DRAWN: Record<PlaceKind, number> = { open: 42, row: 42, fold: 54 };

/** How wide a card is before it is scaled to fill its place. */
const CARD_WIDTH = 620;

/** How tall a node's place is: an open run's holds its card however its words change, so a run that moves on moves nothing. */
const heightOf = ({ kind, mark }: PlaceNode) =>
  kind === 'open' ? Math.ceil(((CARD_WORDS + (mark ?? 0)) * WIDTH) / CARD_WIDTH) : HEIGHT[kind];

/** The zoom from which an open run is its card. */
export const CARD_FROM = 0.82;

/** The least and the most the graph is zoomed. */
export const ZOOM = { least: 0.25, most: 1.6 } as const;

/** The most the whole graph is zoomed to fill its room. */
const WHOLE_MOST = 1.25;

/** The room between two places side by side, between two ranks, and between the linked runs and the others. */
const GAP = { beside: 48, under: 92, apart: 120, column: 28 } as const;

/** How tall the caption's place is, over the runs nothing links. */
const CAPTION = 64;

/** How many runs a column of those nothing links holds at least before the next begins. */
const COLUMN_RUNS = 4;

/** How tall a run is taken to be when a column's least height is said. */
const USUAL = 260;

/** Orders two ids by name. */
const byName = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** The linked places, by dagre, and each link's bends where it crosses a rank. */
function linkedPlaces(nodes: readonly PlaceNode[], links: readonly (Pick<GraphLink, 'from' | 'to'> & { id: string })[]) {
  const g = new Graph();
  g.setGraph({ rankdir: 'TB', nodesep: GAP.beside, edgesep: 28, ranksep: GAP.under });
  g.setDefaultEdgeLabel(() => ({}));
  for (const node of nodes) g.setNode(node.id, { width: WIDTH, height: heightOf(node) });
  for (const { from, to } of links) g.setEdge(from, to);
  if (nodes.length > 0) layout(g);
  const places = nodes.map(({ id, kind }) => {
    const { x, y, height } = g.node(id);
    return { id, kind, x: x - WIDTH / 2, y: y - height / 2, width: WIDTH, height };
  });
  const ranks = new Set(places.map((place) => Math.round(place.y + place.height / 2)));
  const bends = links.map(({ id, from, to }) => {
    const points = ((g.edge(from, to).points ?? []) as Point[]).slice(1, -1);
    return [id, points.filter((point) => ranks.has(Math.round(point.y))).map(({ x, y }) => ({ x, y }))] as const;
  });
  return { places, bends: Object.fromEntries(bends) };
}

/** The places of the runs nothing links, in columns no taller than `tall`, the first at `left`. */
function lonePlaces(nodes: readonly PlaceNode[], left: number, tall: number) {
  let [x, y] = [left, CAPTION];
  return nodes.map((node) => {
    const { id, kind } = node;
    const height = heightOf(node);
    if (y > CAPTION && y + height > tall) [x, y] = [x + WIDTH + GAP.beside, CAPTION];
    const place = { id, kind, x, y, width: WIDTH, height };
    y += height + GAP.column;
    return place;
  });
}

/**
 * Lays the graph out: the linked runs ranked top to bottom, a run under those before it, and the others at their right under a caption, in
 * columns. The same runs and links give the same places, in whatever order they come.
 * @param nodes What the graph draws.
 * @param links The links drawn between them.
 */
export function placesOf(nodes: readonly PlaceNode[], links: readonly (Pick<GraphLink, 'from' | 'to'> & { id: string })[]) {
  const linked = new Set(links.flatMap((link) => [link.from, link.to]));
  const sorted = [...nodes].sort((a, b) => byName(a.id, b.id));
  const ranked = linkedPlaces(
    sorted.filter((node) => linked.has(node.id)),
    [...links].sort((a, b) => byName(a.id, b.id)),
  );
  const right = Math.max(0, ...ranked.places.map((place) => place.x + place.width));
  const under = Math.max(0, ...ranked.places.map((place) => place.y + place.height));
  const left = linked.size > 0 ? right + GAP.apart : 0;
  const alone = lonePlaces(
    sorted.filter((node) => !linked.has(node.id)),
    left,
    Math.max(under, CAPTION + COLUMN_RUNS * (USUAL + GAP.column)),
  );
  const places = [...ranked.places, ...alone].sort((a, b) => a.y - b.y || a.x - b.x);
  return {
    places,
    caption: alone.length > 0 ? { x: left, y: 0, width: WIDTH, height: CAPTION } : null,
    bends: ranked.bends,
    width: Math.max(0, ...places.map((place) => place.x + place.width)),
    height: Math.max(0, ...places.map((place) => place.y + place.height)),
  } satisfies Places;
}

/** What a zoom draws: whether an open run is its card, and how much larger than the ground a row is drawn, so its words keep their size. */
export type Drawn = { readonly card: boolean; readonly scale: number };

/**
 * How much larger than the ground a row is drawn at `zoom`: its inverse, from 1 to 2.4, in steps of a twentieth.
 * @param zoom The view's zoom.
 */
export const rowScale = (zoom: number) => Math.min(2.4, Math.max(1, Math.round(20 / zoom) / 20));

/**
 * The shape drawn in a place: its box on the ground, and the scale what it holds is drawn at. An open run's card fills the place; a row
 * or a fold is as wide as it and stands at its middle.
 * @param place The place, by its box and what it holds.
 * @param drawn What the zoom draws.
 */
export function shapeOf(place: Box & Pick<Place, 'kind'>, drawn: Drawn) {
  const { x, y, width, height } = place;
  if (drawn.card && place.kind === 'open') return { x, y, width, height, scale: width / CARD_WIDTH };
  const tall = DRAWN[place.kind] * drawn.scale;
  return { x, y: y + (height - tall) / 2, width, height: tall, scale: drawn.scale };
}

/** Half the tallest shape drawn on the rank at `y`: past it, a link may bend. */
const halfOf = (places: readonly Place[], y: number, drawn: Drawn) =>
  Math.max(0, ...places.filter((place) => Math.abs(place.y + place.height / 2 - y) < 1).map((place) => shapeOf(place, drawn).height / 2));

/** How far along its first bend a link's word stands, near the run it leaves. */
const WORD_AT = 0.32;

/**
 * A link's line: out of the foot of the shape it leaves, into the head of the one it leads to, bending only between two ranks; its two
 * ends, and where its word stands. A link that leads up, in a ring, leaves by the head and enters by the foot.
 * @param places Every place of the graph.
 * @param from The place it leaves.
 * @param to The place it leads to.
 * @param bends Where it crosses the ranks between them.
 * @param drawn What the zoom draws.
 */
export function lineOf(places: readonly Place[], from: Place, to: Place, bends: readonly Point[], drawn: Drawn) {
  const [out, into] = [shapeOf(from, drawn), shapeOf(to, drawn)];
  const way = into.y >= out.y ? 1 : -1;
  const [outY, intoY] = [out.y + out.height / 2, into.y + into.height / 2];
  const start = { x: out.x + out.width / 2, y: outY + (way * out.height) / 2 };
  const end = { x: into.x + into.width / 2, y: intoY - (way * into.height) / 2 };
  const legs = [
    { x: start.x, enter: start.y, leave: outY + way * halfOf(places, outY, drawn) },
    ...bends.map(({ x, y }) => ({ x, enter: y - way * halfOf(places, y, drawn), leave: y + way * halfOf(places, y, drawn) })),
    { x: end.x, enter: intoY - way * halfOf(places, intoY, drawn), leave: end.y },
  ];
  const [first, next] = [legs[0], legs[1]];
  const back = 1 - WORD_AT;
  const near = back ** 3 + 3 * back ** 2 * WORD_AT;
  const middle = (first.leave + next.enter) / 2;
  const word = {
    x: first.x * near + next.x * (1 - near),
    y: first.leave * back ** 3 + middle * 3 * back * WORD_AT + next.enter * WORD_AT ** 3,
  };
  return { path: pathOf(legs), start, end, word };
}

/** Where the graph's ground stands in its room: how far it is moved, in pixels, and how much it is zoomed. */
export type View = Point & { readonly zoom: number };

/** The room the graph is drawn in, in pixels, and how much of its foot something stands over. */
export type Room = { readonly width: number; readonly height: number; readonly foot: number };

/** The room left round the whole graph. */
const MARGIN = { side: 24, top: 28 } as const;

/** Where a length starts so that it stands in the middle of its room, or at the start of it where it is longer. */
const middleOf = (length: number, room: number) => Math.max(0, (room - length) / 2);

/**
 * The view that shows the whole graph, as large as its room lets it, up to 125%. Where the least zoom does not hold it, the view shows
 * its top left.
 * @param graph The graph's size on its ground.
 * @param room The room it is drawn in.
 */
export function wholeView(graph: Pick<Places, 'width' | 'height'>, room: Room) {
  const [across, down] = [room.width - 2 * MARGIN.side, room.height - MARGIN.top - room.foot];
  const fits = Math.min(across / Math.max(1, graph.width), down / Math.max(1, graph.height), WHOLE_MOST);
  const zoom = Math.max(ZOOM.least, fits);
  return {
    x: MARGIN.side + middleOf(graph.width * zoom, across),
    y: MARGIN.top + middleOf(graph.height * zoom, down),
    zoom,
  } satisfies View;
}

/**
 * Whether a box of the ground is wholly in the room at a view, to the pixel.
 * @param box The box, on the graph's ground.
 * @param view Where the ground stands.
 * @param room The room it is drawn in.
 */
export const inRoom = (box: Box, view: View, room: Pick<Room, 'width' | 'height'>) => {
  const [left, top] = [view.x + box.x * view.zoom, view.y + box.y * view.zoom];
  return left >= -1 && top >= -1 && left + box.width * view.zoom <= room.width + 1 && top + box.height * view.zoom <= room.height + 1;
};

/**
 * A view zoomed by a factor about a point of the room, which keeps under it what it stood on, and never past the least or the most.
 * @param view The view.
 * @param by How many times larger.
 * @param at The point, from the room's top left.
 */
export function zoomedAt(view: View, by: number, at: Point) {
  const zoom = Math.min(ZOOM.most, Math.max(ZOOM.least, view.zoom * by));
  const grown = zoom / view.zoom;
  return { x: at.x - (at.x - view.x) * grown, y: at.y - (at.y - view.y) * grown, zoom } satisfies View;
}

/**
 * Whether two views show the same, to half a pixel.
 * @param a A view.
 * @param b Another.
 */
export const sameView = (a: View, b: View) => Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) < 0.5 && Math.abs(a.zoom - b.zoom) < 0.0005;
