/**
 * Where everything on the graph of the runs in flight stands: each run's place, a fixed box laid out by dagre top to bottom and never
 * placed by hand; what the zoom draws in it, a row or a card; what an opened list of parts moves; where a link's two ends are; and the
 * views that show the whole graph, one run or several.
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

/**
 * A run's or a fold's place, by its box while closed. A fold has as many `rows` as parts, and `open` says how much of them is drawn, from 0
 * to 1.
 */
export type Place = Box & { readonly id: string; readonly kind: PlaceKind; readonly rows?: number; readonly open?: number };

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

/** What the graph is laid out from: an id, what stands there, a fold's parts, and how tall an open run's steps' graph is on its card. */
export type PlaceNode = Pick<Place, 'id' | 'kind' | 'rows'> & { readonly mark?: number };

/** How tall each kind of place is but for an open run's graph. */
const HEIGHT: Record<PlaceKind, number> = { open: 0, row: 84, fold: 128 };

/** How tall a card is at its tallest but for its steps' graph, before it is scaled: a title of two lines, a condition, and the rest. */
const CARD_WORDS = 158;

/** How tall what a place draws is before it is scaled: a row, and the box of parts to come. */
const DRAWN: Record<PlaceKind, number> = { open: 42, row: 42, fold: 54 };

/** How tall an opened list of parts is before it is scaled: each of its lines, and the room under them. */
export const LIST = { row: 26, foot: 12 } as const;

/** The most a row or a fold is drawn larger than the ground, whose room an opened list is kept, so the zoom moves nothing. */
const LARGEST = 2.4;

/** How much taller than closed a place is drawn, before it is scaled: the part of a fold's list that is open. */
const grownOf = ({ rows = 0, open = 0 }: Pick<Place, 'rows' | 'open'>) => open * (rows * LIST.row + LIST.foot);

/** How wide a card is before it is scaled to fill its place. */
export const CARD_WIDTH = 620;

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
const GAP = { beside: 48, under: 92, apart: 120, column: 56 } as const;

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
  const places = nodes.map<Place>(({ id, kind, rows }) => {
    const { x, y, height } = g.node(id);
    return { id, kind, ...(rows !== undefined && { rows }), x: x - WIDTH / 2, y: y - height / 2, width: WIDTH, height };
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

/**
 * The places with the folds opened as far as `opened` says: a fold and its rank stay, and all that stands on a rank under it, runs and
 * bends, moves down by the tallest list of that rank; nothing moves sideways, nor do the runs nothing links.
 * @param laid The graph's layout, every fold closed.
 * @param opened How much of each fold's list is drawn, by the fold's id, from 0 to 1; a fold not in it is closed.
 */
export function openedPlaces(laid: Places, opened: Readonly<Record<string, number>>) {
  const grown = laid.places
    .map((place) => ({ ...place, open: opened[place.id] ?? 0 }))
    .filter((place) => place.kind === 'fold' && place.open > 0)
    .map((place) => ({ middle: Math.round(place.y + place.height / 2), by: grownOf(place) * LARGEST }));
  if (grown.length === 0) return laid;
  const ranks = [...new Set(grown.map(({ middle }) => middle))];
  const tallest = ranks.map((rank) => ({ rank, by: Math.max(...grown.filter(({ middle }) => middle === rank).map(({ by }) => by)) }));
  const under = (middle: number) => tallest.filter(({ rank }) => Math.round(middle) > rank).reduce((sum, { by }) => sum + by, 0);
  const alone = laid.caption?.x ?? Infinity;
  const places = laid.places.map<Place>((place) => {
    const y = place.x >= alone ? place.y : place.y + under(place.y + place.height / 2);
    return place.kind === 'fold' ? { ...place, y, open: opened[place.id] ?? 0 } : { ...place, y };
  });
  return {
    ...laid,
    places,
    bends: Object.fromEntries(Object.entries(laid.bends).map(([id, points]) => [id, points.map(({ x, y }) => ({ x, y: y + under(y) }))])),
    height: Math.max(...places.map((place) => place.y + roomOf(place).height)),
  } satisfies Places;
}

/**
 * The box a place takes on the ground, the room kept for its list included as far as it is open.
 * @param place The place.
 */
export const roomOf = (place: Place) => ({
  x: place.x,
  y: place.y,
  width: place.width,
  height: place.height + grownOf(place) * LARGEST,
});

/**
 * What a zoom draws: whether an open run is its card, how much larger than the ground a row is drawn, so its words keep their size, and
 * the run picked, null for none, which is its card at any zoom, `pickedWide` wide before it is scaled (`pickedWideOf`).
 */
export type Drawn = { readonly card: boolean; readonly scale: number; readonly picked: string | null; readonly pickedWide: number };

/**
 * How much larger than the ground a row is drawn at `zoom`: its inverse, from 1 to 2.4, in steps of a twentieth.
 * @param zoom The view's zoom.
 */
export const rowScale = (zoom: number) => Math.min(LARGEST, Math.max(1, Math.round(20 / zoom) / 20));

/**
 * Whether a place draws its run as a card: an open run's, once the zoom has the room or the run is picked.
 * @param place The place, by its id and what it holds.
 * @param drawn What the zoom draws.
 */
export const isCard = (place: Pick<Place, 'id' | 'kind'>, drawn: Drawn) =>
  place.kind === 'open' && (drawn.card || place.id === drawn.picked);

/**
 * The shape drawn in a place: its box on the ground, and the scale what it holds is drawn at. An open run's card fills the place, but a
 * picked one in a narrow room, which is as tall and stands at its middle, narrower; a row or a fold is as wide as it and stands at its
 * middle, and a fold's list grows down from there.
 * @param place The place, by its box and what it holds.
 * @param drawn What the zoom draws.
 */
export function shapeOf(place: Place, drawn: Drawn) {
  const { x, y, width, height } = place;
  if (isCard(place, drawn)) {
    const scale = width / CARD_WIDTH;
    const wide = place.id === drawn.picked ? drawn.pickedWide * scale : width;
    return { x: x + (width - wide) / 2, y, width: wide, height, scale };
  }
  const tall = DRAWN[place.kind] * drawn.scale;
  return { x, y: y + (height - tall) / 2, width, height: tall + grownOf(place) * drawn.scale, scale: drawn.scale };
}

/** The middle of a place's rank, which its closed shape stands at. */
const rankOf = (place: Box) => place.y + place.height / 2;

/** Where the shapes drawn on the rank at `y` end, above it and under it: past them, a link may bend. */
function edgesOf(places: readonly Place[], y: number, drawn: Drawn) {
  const shapes = places.filter((place) => Math.abs(rankOf(place) - y) < 1).map((place) => shapeOf(place, drawn));
  return { above: Math.min(y, ...shapes.map((shape) => shape.y)), under: Math.max(y, ...shapes.map((shape) => shape.y + shape.height)) };
}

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
  const start = { x: out.x + out.width / 2, y: way > 0 ? out.y + out.height : out.y };
  const end = { x: into.x + into.width / 2, y: way > 0 ? into.y : into.y + into.height };
  const crosses = (y: number) => {
    const { above, under } = edgesOf(places, y, drawn);
    return way > 0 ? { enter: above, leave: under } : { enter: under, leave: above };
  };
  const legs = [
    { x: start.x, enter: start.y, leave: crosses(rankOf(from)).leave },
    ...bends.map(({ x, y }) => ({ x, ...crosses(y) })),
    { x: end.x, enter: crosses(rankOf(to)).enter, leave: end.y },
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

/** How much of the room the graph is shown in, inside its margins and above its foot. */
const insideOf = (room: Room) => ({ across: room.width - 2 * MARGIN.side, down: room.height - MARGIN.top - room.foot });

/**
 * The view that shows a box in the middle of the room, as large as the room lets it, up to `most`. Where the least zoom does not hold it,
 * the view shows its top left.
 */
function boxView({ x, y, width, height }: Box, room: Room, most: number) {
  const { across, down } = insideOf(room);
  const zoom = Math.max(ZOOM.least, Math.min(across / Math.max(1, width), down / Math.max(1, height), most));
  return {
    x: MARGIN.side + middleOf(width * zoom, across) - x * zoom,
    y: MARGIN.top + middleOf(height * zoom, down) - y * zoom,
    zoom,
  } satisfies View;
}

/**
 * The view that shows the whole graph, as large as its room lets it, up to 125%. Where the least zoom does not hold it, the view shows
 * its top left.
 * @param graph The graph's size on its ground.
 * @param room The room it is drawn in.
 */
export const wholeView = (graph: Pick<Places, 'width' | 'height'>, room: Room) => boxView({ x: 0, y: 0, ...graph }, room, WHOLE_MOST);

/** The most a view of several runs is zoomed, under `CARD_FROM`, so they stay rows. */
const FRAMED_MOST = 0.8;

/**
 * The view that frames several places, the same whatever view it is asked from; its runs stay rows.
 * @param places The places, one at least.
 * @param room The room they are drawn in.
 */
export function framedView(places: readonly Place[], room: Room) {
  const boxes = places.map(roomOf);
  const [x, y] = [Math.min(...boxes.map((box) => box.x)), Math.min(...boxes.map((box) => box.y))];
  const [right, foot] = [Math.max(...boxes.map((box) => box.x + box.width)), Math.max(...boxes.map((box) => box.y + box.height))];
  return boxView({ x, y, width: right - x, height: foot - y }, room, FRAMED_MOST);
}

/** How tall the action under a picked run is before it is scaled as a row is, and how far it stands under the run. */
export const ACTION = { height: 40, gap: 6 } as const;

/** The least a picked run is zoomed where its room lets it. */
const PICKED_LEAST = 0.7;

/** The zoom a card is drawn at its own size at, a little under `CARD_FROM`, so the runs around a picked one stay rows. */
const CARD_OWN = CARD_WIDTH / WIDTH;

/** Whether a room is too narrow for a card as wide as its place to be read in it. */
const isNarrow = (room: Room) => insideOf(room).across < WIDTH * PICKED_LEAST;

/**
 * How wide a picked run's card is drawn, before it is scaled: as every card, or as wide as the room where that is too narrow to read
 * one in.
 * @param room The room it is drawn in.
 */
export const pickedWideOf = (room: Room) => (isNarrow(room) ? Math.max(1, insideOf(room).across) : CARD_WIDTH);

/**
 * The view of a picked run, in the middle of the room with its action under it: at the zoom it is asked from, but large enough to read and
 * never larger than fits. In a narrow room an open run's card is as wide as the room (`pickedWideOf`), and is shown at its own size. Asked
 * again from its own answer it is the same.
 * @param place The run's place.
 * @param zoom The zoom it is asked from.
 * @param room The room it is drawn in.
 */
export function pickedView(place: Place, zoom: number, room: Room) {
  const { across, down } = insideOf(room);
  const under = ACTION.height + ACTION.gap;
  const large = down / (place.height + under);
  const own = place.kind === 'open' && isNarrow(room);
  const fits = Math.min(own ? CARD_OWN : across / place.width, large > 1 ? large : (down - under) / place.height);
  const at = Math.max(ZOOM.least, Math.min(ZOOM.most, fits, own ? CARD_OWN : Math.max(PICKED_LEAST, zoom)));
  return {
    x: MARGIN.side + (across - place.width * at) / 2 - place.x * at,
    y: MARGIN.top + middleOf((place.height + under * rowScale(at)) * at, down) - place.y * at,
    zoom: at,
  } satisfies View;
}

/**
 * The view moved as little as brings a box wholly into the room, at the same zoom; the box's top left where the room does not hold it.
 * @param box The box, on the graph's ground.
 * @param view Where the ground stands.
 * @param room The room it is drawn in.
 */
export function broughtView(box: Box, view: View, room: Room) {
  const { across, down } = insideOf(room);
  const into = (at: number, length: number, start: number, inside: number) => Math.max(start, Math.min(at, start + inside - length)) - at;
  const [left, top] = [view.x + box.x * view.zoom, view.y + box.y * view.zoom];
  return {
    x: view.x + into(left, box.width * view.zoom, MARGIN.side, across),
    y: view.y + into(top, box.height * view.zoom, MARGIN.top, down),
    zoom: view.zoom,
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
