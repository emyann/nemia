import { defaultStringifySearch } from '@tanstack/react-router';
import { BookOpen, Bot, ChartColumn, Factory, Hourglass, Library, type LucideIcon, Settings } from 'lucide-react';
import { personOf } from '../../lib/agentName.ts';
import { openRunsQuery } from '../../lib/api/runs.ts';

/** Whether `path` is `to` or a page under it: `/agents/new` is under `/agents`, `/agentsx` is not. */
const under = (to: string) => (path: string) => path === to || path.startsWith(`${to}/`);

/** A destination of the store's rail, by its key. */
type RailId = 'factories' | 'waiting' | 'agents' | 'skills' | 'library' | 'stats' | 'settings';

/** A place of a factory's pane, by its key: its lists, then its settings. */
export type PanePlace = 'runs' | 'inbox' | 'workflows' | 'agents' | 'skills' | 'proposals' | 'settings';

/**
 * Where a page sits in the frame: at the store's level, under a destination of the rail or her face (`nemia`, her chat's own page); or at
 * one factory's level, under a place of its pane.
 */
export type Seat =
  | { readonly level: 'store'; readonly rail: RailId | 'nemia' }
  | { readonly level: 'factory'; readonly factory: string; readonly place: PanePlace };

/** A strip of tabs: its name, said to a screen reader, and its tabs in their order, each the address of its page and its name. */
type Strip = { readonly label: string; readonly tabs: readonly { readonly to: string; readonly label: string }[] };

/**
 * The strip of Settings, its tabs in their order: what is set for the whole store, what the repository offers a step, what the server
 * needs to run its factories, the person's tokens, which reach the store, and the roles that say who may do what in it.
 */
const SETTINGS: Strip = {
  label: 'Settings',
  tabs: [
    { to: '/settings', label: 'Settings' },
    { to: '/capabilities', label: 'Capabilities' },
    { to: '/setup', label: 'Setup' },
    { to: '/tokens', label: 'Tokens' },
    { to: '/roles', label: 'Roles' },
  ],
};

/** The strip of the Library, its tabs in their order: what the factories add of every kind, the agents and skills, and the workflows. */
const LIBRARY: Strip = {
  label: 'Library',
  tabs: [
    { to: '/library', label: 'Library' },
    { to: '/agents', label: 'Agents and skills' },
    { to: '/workflows', label: 'Workflows' },
  ],
};

/**
 * The strip of the place whose tab's page `path` is, itself and not a page under it; none on any other page.
 *
 * @param path the address of the page
 */
export const tabsOf = (path: string) => [SETTINGS, LIBRARY].find((strip) => strip.tabs.some((tab) => tab.to === path));

/** The store's pages, each with the rail destination it sits under, in the order they are read: the first that holds the path wins. */
const STORE_SEATS: readonly { lights: (path: string) => boolean; rail: RailId | 'nemia'; name: string }[] = [
  { lights: (path) => path === '/', rail: 'factories', name: 'Factories' },
  { lights: under('/welcome'), rail: 'factories', name: 'Welcome' },
  { lights: (path) => under('/runs')(path) || under('/labels')(path), rail: 'waiting', name: 'Runs' },
  { lights: under('/inbox'), rail: 'waiting', name: 'Inbox' },
  { lights: (path) => LIBRARY.tabs.some((tab) => under(tab.to)(path)), rail: 'library', name: 'Library' },
  { lights: under('/stats'), rail: 'stats', name: 'Stats' },
  { lights: (path) => SETTINGS.tabs.some((tab) => under(tab.to)(path)), rail: 'settings', name: 'Settings' },
  { lights: under('/chat'), rail: 'nemia', name: 'Nemia' },
];

/** The pane's place each first segment under a factory's path opens. */
const PLACE_OF_SEGMENT: Readonly<Record<string, PanePlace>> = {
  runs: 'runs',
  inbox: 'inbox',
  workflows: 'workflows',
  agents: 'agents',
  skills: 'skills',
  proposals: 'proposals',
  settings: 'settings',
  volume: 'settings',
  roles: 'settings',
};

/**
 * Where the page at `path` sits: under `/factories/<name>`, that factory's level, at the pane's place its next segment names (its Runs,
 * where the address leads, for none); every other page of the board, the store's level, under the rail's destination that holds it; none
 * for an address no route has. The path alone decides: no page's search names its level.
 *
 * @param path the address of the page
 */
export function seatOf(path: string) {
  const factory = /^\/factories\/([^/]+)(?:\/([^/]+))?/.exec(path);
  if (factory) {
    const place = factory[2] === undefined ? 'runs' : PLACE_OF_SEGMENT[factory[2]];
    return (place && { level: 'factory', factory: decodeURIComponent(factory[1] ?? ''), place }) satisfies Seat | undefined;
  }
  const store = STORE_SEATS.find((seat) => seat.lights(path));
  return (store && { level: 'store', rail: store.rail }) satisfies Seat | undefined;
}

/**
 * The factory a seat sits in: its own on a factory's page, none at the store's level or for no seat.
 *
 * @param seat where the page sits
 */
export const seatFactory = (seat: Seat | undefined) => (seat?.level === 'factory' ? seat.factory : undefined);

/**
 * Whether the page at `path` is an Inbox's list, the store's or a factory's, and the factory it is of: the pages that file a card from
 * their head. None for a card's page and for every other page.
 * @param path The address of the page.
 */
export function inboxListOf(path: string) {
  const found = /^\/(?:factories\/([^/]+)\/)?inbox\/?$/.exec(path);
  if (!found) return undefined;
  return found[1] === undefined ? {} : { factory: decodeURIComponent(found[1]) };
}

/**
 * Whether the page at `path` is a factory's Runs list, and the factory it is of: the page that starts a run from its head. None for a
 * run's page, the store's Runs and every other page.
 * @param path The address of the page.
 */
export function runsListOf(path: string) {
  const found = /^\/factories\/([^/]+)\/runs\/?$/.exec(path);
  return found === null ? undefined : { factory: decodeURIComponent(found[1] ?? '') };
}

/** A destination of the rail: its key, its name and its icon. */
type RailDestination = { readonly id: RailId; readonly label: string; readonly icon: LucideIcon };

/** A group of the rail: its name, said to a screen reader and drawn over its destinations, and its destinations in their order. */
export type RailGroup = { readonly id: 'across' | 'yours' | 'you'; readonly label: string; readonly items: readonly RailDestination[] };

/**
 * The store rail's groups, under Nemia's face: what spans factories (Factories, the canvas of them all, and Waiting, what waits on the
 * person in every factory); the person's own library (their agents, their skills, and the store's Library of every kind with the factories
 * that add each); and at the foot the person's (Stats and Settings).
 */
export const RAIL_GROUPS: readonly RailGroup[] = [
  {
    id: 'across',
    label: 'Across factories',
    items: [
      { id: 'factories', label: 'Factories', icon: Factory },
      { id: 'waiting', label: 'Waiting', icon: Hourglass },
    ],
  },
  {
    id: 'yours',
    label: 'Yours',
    items: [
      { id: 'agents', label: 'Agents', icon: Bot },
      { id: 'skills', label: 'Skills', icon: BookOpen },
      { id: 'library', label: 'Library', icon: Library },
    ],
  },
  {
    id: 'you',
    label: 'You',
    items: [
      { id: 'stats', label: 'Stats', icon: ChartColumn },
      { id: 'settings', label: 'Settings', icon: Settings },
    ],
  },
];

/** Where each destination of the rail leads: Skills to its section of the Agents page, the Library to its own page. */
const RAIL_HREF: Readonly<Record<RailId, string>> = {
  factories: '/',
  waiting: '/runs',
  agents: '/agents',
  skills: '/agents#skills',
  library: '/library',
  stats: '/stats',
  settings: '/settings',
};

/**
 * Where the rail's destination `id` leads.
 *
 * @param id the destination's key
 */
export const railHref = (id: RailId) => RAIL_HREF[id];

/**
 * The rail's destination lit at `seat`: its own on a store page, Factories on any factory's page, none on her chat's page (her face says
 * it) and for no seat.
 *
 * @param seat where the page sits
 */
export function litOf(seat: Seat | undefined) {
  if (seat === undefined) return undefined;
  if (seat.level === 'factory') return 'factories';
  return seat.rail === 'nemia' ? undefined : seat.rail;
}

/** A place of the pane: its key and its name. */
type PanePlaceItem = { readonly id: PanePlace; readonly label: string };

/**
 * The factory pane's places, in their order: its runs, its inbox, its workflows, its agents, its skills, its proposals and its
 * settings.
 */
export const PANE_PLACES: readonly PanePlaceItem[] = [
  { id: 'runs', label: 'Runs' },
  { id: 'inbox', label: 'Inbox' },
  { id: 'workflows', label: 'Workflows' },
  { id: 'agents', label: 'Agents' },
  { id: 'skills', label: 'Skills' },
  { id: 'proposals', label: 'Proposals' },
  { id: 'settings', label: 'Settings' },
];

/**
 * The address of `place` in `factory`'s pane, its name escaped, under `/factories/<name>`.
 *
 * @param place the pane's place
 * @param factory the factory's name
 */
export const placeHref = (place: PanePlace, factory: string) => `/factories/${encodeURIComponent(factory)}/${place}`;

/**
 * The open runs the frame counts at `path`: the run list of the factory the page sits in (`seatOf`), every factory's at the store's
 * level — the one query the pane's Runs line and Nemia's cue read their `counts.waiting` from, and the Runs page's own when no label
 * selector narrows it, so the three say one number and are read again together.
 *
 * @param path the address of the page
 */
export const frameRunsQuery = (path: string) => openRunsQuery(seatFactory(seatOf(path)));

/**
 * The pane's places whose page reads one object by the next segment, a run, a card or a proposal, which a pick sends to the place's list.
 */
const OBJECT_PLACES: ReadonlySet<string> = new Set(['runs', 'inbox', 'proposals']);

/**
 * Where picking `factory` takes the page at `path` with `search`, as an address: on a factory's page, the same place in the picked
 * factory, every key of its search kept but `repo`, the repository of the factory left — a workflow's page, a step's, an agent's or a
 * skill's the same name read there, a run's, a card's or a proposal's page the place's list; on the
 * store's Capabilities, the picked factory's Skills; on any other page of the store's level, the picked factory's Runs.
 *
 * @param path the address of the page
 * @param search the page's search
 * @param factory the factory picked
 */
export function pickTo(path: string, search: Record<string, unknown>, factory: string) {
  const seat = seatOf(path);
  if (seat?.level !== 'factory') return placeHref(path === '/capabilities' ? 'skills' : 'runs', factory);
  if (seat.place === 'settings') {
    const settings = placeHref('settings', factory);
    return path.split('/')[3] === 'roles' ? settings.replace(/\/settings$/, '/roles') : settings;
  }
  const rest = path.split('/').slice(4);
  const { repo: _repo, ...kept } = search;
  if (rest.length > 0 && OBJECT_PLACES.has(seat.place)) return placeHref(seat.place, factory);
  const tail = rest.length > 0 ? `/${rest.join('/')}` : '';
  return `${placeHref(seat.place, factory)}${tail}${defaultStringifySearch(kept)}`;
}

/**
 * The name a page's head gives the page at `path`: under a factory's path its pane's place, at the store's level the page's own, the
 * rail's destination it sits under holding several (Waiting the runs and the inbox, the Library its three pages); none for an
 * address no route has. A factory's agent's page is named by the agent, as a person's.
 *
 * @param path the address of the page
 */
export function pageNameOf(path: string) {
  const seat = seatOf(path);
  const agent = /^\/factories\/[^/]+\/agents\/([^/]+)\/?$/.exec(path);
  if (agent) return personOf(decodeURIComponent(agent[1] ?? ''));
  if (seat?.level === 'factory') return PANE_PLACES.find((place) => place.id === seat.place)?.label;
  return seat && STORE_SEATS.find((one) => one.lights(path))?.name;
}
