import type { GlyphName } from 'ui/parts';
import { linkOptions } from '@tanstack/react-router';
import { sourceParts } from '../../lib/api/catalogSource.ts';
import { openRunsQuery } from '../../lib/api/runs.ts';
import { stepLink, workflowLink, workflowsLink } from '../../lib/factoryAddress.ts';

/**
 * A segment of an address as it is read: decoded, or as it stands where it holds a percent sign that encodes nothing, since an address a
 * person types may hold one and the frame is drawn from it.
 * @param segment The segment, as the address writes it.
 */
function segmentRead(segment: string) {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

/** Whether `path` is `to` or a page under it: `/agents/new` is under `/agents`, `/agentsx` is not. */
const under = (to: string) => (path: string) => path === to || path.startsWith(`${to}/`);

/**
 * A line of the store's level in the sidebar, by its key; `account` is the account block, which the Settings tabs sit under, and `nemia`
 * her role line, which opens her page, and `newFactory` the + beside the factories, which opens the form that creates one.
 */
type StorePlace = 'home' | 'waiting' | 'library' | 'files' | 'storage' | 'stats' | 'account' | 'nemia' | 'newFactory';

/** A place of a factory, by its key: its lists, then its settings, which the sidebar draws as a control and not a line. */
export type FactoryPlace =
  | 'inbox'
  | 'runs'
  | 'proposals'
  | 'workflows'
  | 'agents'
  | 'skills'
  | 'mcp'
  | 'permissions'
  | 'stats'
  | 'settings';

/**
 * Where a page sits in the frame: at the store's level, under a line of the sidebar, her role line or her face (`chat`, her chat's
 * own page); or at one factory's level, under a place of that factory.
 */
export type Seat =
  | { readonly level: 'store'; readonly place: StorePlace | 'chat' }
  | { readonly level: 'factory'; readonly factory: string; readonly place: FactoryPlace };

/** A strip of tabs: its name, said to a screen reader, and its tabs in their order, each the address of its page and its name. */
type Strip = { readonly label: string; readonly tabs: readonly { readonly to: string; readonly label: string }[] };

/**
 * The strip of Settings, its tabs in their order: the server's own settings, what the server
 * needs to run its factories, the person's tokens, which reach the store, the roles that say who may do what in it, and the audit log
 * of what was written.
 */
const SETTINGS: Strip = {
  label: 'Settings',
  tabs: [
    { to: '/settings', label: 'Server' },
    { to: '/setup', label: 'Setup' },
    { to: '/tokens', label: 'Tokens' },
    { to: '/roles', label: 'Roles' },
    { to: '/audit', label: 'Audit log' },
  ],
};

/**
 * The strip of the Library, its tabs in their order: the templates a factory is made from, the add-ons that extend one, the blocks
 * (workflows, agents, skills and servers) a factory adds, and the catalogs read for more.
 */
const LIBRARY: Strip = {
  label: 'Library',
  tabs: [
    { to: '/templates', label: 'Templates' },
    { to: '/add-ons', label: 'Add-ons' },
    { to: '/library', label: 'Blocks' },
    { to: '/catalogs', label: 'Catalogs' },
  ],
};

/** The Library's pages no tab names: the workflows, and the agents and skills, each a page of blocks of one kind. */
const LIBRARY_PAGES = ['/workflows', '/agents'];

/**
 * The strip of the place whose tab's page `path` is, itself and not a page under it; none on any other page.
 *
 * @param path the address of the page
 */
export const tabsOf = (path: string) => [SETTINGS, LIBRARY].find((strip) => strip.tabs.some((tab) => tab.to === path));

/** The store's pages, each with the sidebar line it sits under, in the order they are read: the first that holds the path wins. */
const STORE_SEATS: readonly { lights: (path: string) => boolean; place: StorePlace | 'chat'; name: string }[] = [
  { lights: (path) => path === '/', place: 'home', name: 'Home' },
  { lights: under('/welcome'), place: 'home', name: 'Welcome' },
  { lights: (path) => under('/runs')(path) || under('/labels')(path), place: 'waiting', name: 'Runs' },
  { lights: under('/inbox'), place: 'waiting', name: 'Inbox' },
  {
    lights: (path) => [...LIBRARY.tabs.map((tab) => tab.to), ...LIBRARY_PAGES].some((to) => under(to)(path)),
    place: 'library',
    name: 'Library',
  },
  { lights: under('/files'), place: 'files', name: 'Files' },
  { lights: under('/storage'), place: 'storage', name: 'Storage' },
  { lights: under('/stats'), place: 'stats', name: 'Stats' },
  { lights: (path) => SETTINGS.tabs.some((tab) => under(tab.to)(path)), place: 'account', name: 'Settings' },
  { lights: under('/nemia'), place: 'nemia', name: 'Nemia' },
  { lights: under('/chat'), place: 'chat', name: 'Nemia' },
  { lights: under('/new-factory'), place: 'newFactory', name: 'New factory' },
];

/** The place each first segment under a factory's path opens. */
const PLACE_OF_SEGMENT: Readonly<Record<string, FactoryPlace>> = {
  runs: 'runs',
  inbox: 'inbox',
  workflows: 'workflows',
  agents: 'agents',
  skills: 'skills',
  mcp: 'mcp',
  permissions: 'permissions',
  stats: 'stats',
  proposals: 'proposals',
  settings: 'settings',
  volume: 'settings',
  'first-folder': 'runs',
  roles: 'settings',
};

/**
 * Where the page at `path` sits: under `/factories/<name>`, that factory's level, at the place its next segment names (its Runs,
 * where the address leads, for none); every other page of the board, the store's level, under the sidebar's line that holds it; none
 * for an address no route has. The path alone decides: no page's search names its level.
 *
 * @param path the address of the page
 */
export function seatOf(path: string) {
  const factory = /^\/factories\/([^/]+)(?:\/([^/]+))?/.exec(path);
  if (factory) {
    const place = factory[2] === undefined ? 'runs' : PLACE_OF_SEGMENT[factory[2]];
    return (place && { level: 'factory', factory: segmentRead(factory[1] ?? ''), place }) satisfies Seat | undefined;
  }
  const store = STORE_SEATS.find((seat) => seat.lights(path));
  return (store && { level: 'store', place: store.place }) satisfies Seat | undefined;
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
  return found[1] === undefined ? {} : { factory: segmentRead(found[1]) };
}

/**
 * Whether the page at `path` is a factory's Runs list, and the factory it is of: the page that starts a run from its head. None for a
 * run's page, the store's Runs and every other page.
 * @param path The address of the page.
 */
export function runsListOf(path: string) {
  const found = /^\/factories\/([^/]+)\/runs\/?$/.exec(path);
  return found === null ? undefined : { factory: segmentRead(found[1] ?? '') };
}

/**
 * Whether the page at `path` is Settings' Tokens, the page that creates a token from its head.
 * @param path The address of the page.
 */
export function tokensPageOf(path: string) {
  return /^\/tokens\/?$/.test(path);
}

/**
 * Whether the page at `path` is a Workflows list, the library's or a factory's, and the factory it is of: the page that makes a workflow
 * from its head. None for a workflow's page and every other page.
 * @param path The address of the page.
 */
export function workflowsListOf(path: string) {
  const found = /^\/(?:factories\/([^/]+)\/)?workflows\/?$/.exec(path);
  if (!found) return undefined;
  return found[1] === undefined ? {} : { factory: segmentRead(found[1]) };
}

/** A line of the store's level, as the sidebar draws it: its key, its name, where it leads and its glyph. */
type StoreLine = {
  readonly id: Exclude<StorePlace, 'account' | 'nemia' | 'newFactory'>;
  readonly label: string;
  readonly href: string;
  readonly glyph: GlyphName;
};

/** The store's lines of the sidebar: Home and Waiting above the factories, Library, Files, Storage and Stats at its foot. */
export const STORE_LINES: { readonly top: readonly StoreLine[]; readonly foot: readonly StoreLine[] } = {
  top: [
    { id: 'home', label: 'Home', href: '/', glyph: 'home' },
    { id: 'waiting', label: 'Waiting', href: '/runs', glyph: 'waiting' },
  ],
  foot: [
    { id: 'library', label: 'Library', href: '/templates', glyph: 'library' },
    { id: 'files', label: 'Files', href: '/files', glyph: 'folder' },
    { id: 'storage', label: 'Storage', href: '/storage', glyph: 'storage' },
    { id: 'stats', label: 'Stats', href: '/stats', glyph: 'stats' },
  ],
};

/** A place of an open factory, as the sidebar lists it: its key, its name and its glyph. */
type FactoryLine = { readonly id: Exclude<FactoryPlace, 'settings'>; readonly label: string; readonly glyph: GlyphName };

/** The places an open factory lists, in their order; its Settings is a control at the end of its line, not one of them. */
export const FACTORY_PLACES: readonly FactoryLine[] = [
  { id: 'inbox', label: 'Inbox', glyph: 'inbox' },
  { id: 'runs', label: 'Runs', glyph: 'runs' },
  { id: 'proposals', label: 'Proposals', glyph: 'proposals' },
  { id: 'workflows', label: 'Workflows', glyph: 'workflows' },
  { id: 'agents', label: 'Agents', glyph: 'agents' },
  { id: 'skills', label: 'Skills', glyph: 'skills' },
  { id: 'mcp', label: 'MCP', glyph: 'mcp' },
  { id: 'permissions', label: 'Permissions', glyph: 'roles' },
  { id: 'stats', label: 'Stats', glyph: 'stats' },
];

/**
 * The line of the store's level the sidebar lights at `seat`: its own on a store page, the account block on a Settings tab, none on a
 * factory's page (its line is open), on her chat's page (her face says it) and for no seat; her role line on her page, and the + on the
 * New factory page.
 *
 * @param seat where the page sits
 */
export const storeLitOf = (seat: Seat | undefined) => (seat?.level === 'store' && seat.place !== 'chat' ? seat.place : undefined);

/**
 * The address of `place` in `factory`, its name escaped, under `/factories/<name>`.
 *
 * @param place the place
 * @param factory the factory's name
 */
export const placeHref = (place: FactoryPlace, factory: string) => `/factories/${encodeURIComponent(factory)}/${place}`;

/**
 * The open runs the frame counts at `path`: the run list of the factory the page sits in (`seatOf`), every factory's at the store's
 * level — the one query the Runs page's chip and Nemia's cue read their `counts.waiting` from, and the Runs page's own when no label
 * selector narrows it, so the three say one number and are read again together.
 *
 * @param path the address of the page
 */
export const frameRunsQuery = (path: string) => openRunsQuery(seatFactory(seatOf(path)));

/** Where a level leads, as `linkOptions` gives a link: a route, its params, its search and its hash. */
type LevelTo = {
  readonly to: string;
  readonly params?: Readonly<Record<string, string>>;
  readonly search?: Readonly<Record<string, unknown>>;
  readonly hash?: string;
};

/**
 * A level above a page, in its head: its name and where it leads. A `place` has one of the board's own short names, a `thing` one
 * somebody gave it; a `run` is named by its id here, and by its title where the head has read it.
 */
export type Level = { readonly kind: 'place' | 'thing' | 'run'; readonly name: string; readonly to: LevelTo };

/** What a page's head says: the levels above the page, after its factory, and its name where the page is a place. */
type Head = { readonly levels: readonly Level[]; readonly name?: string };

/** What of a page's search its levels keep: the repository it is read on, and the try each step shows. */
type Kept = { readonly repo?: string | undefined; readonly tries?: string | undefined };

/** A level that is a place, by its name and where it leads. */
const placeLevel = (name: string, to: LevelTo) => ({ kind: 'place', name, to }) satisfies Level;

/** The Library, where its line in the sidebar leads. */
const LIBRARY_LEVEL = placeLevel('Library', linkOptions({ to: '/templates' }));

/** The Library's Catalogs. */
const CATALOGS_LEVEL = placeLevel('Catalogs', linkOptions({ to: '/catalogs' }));

/** A place of a factory, as a level above a page of it. */
const factoryPlaceLevel = (factory: string, name: string, one: FactoryPlace) =>
  placeLevel(name, { to: `/factories/$factory/${one}`, params: { factory } });

/** The list a factory's thing is in, or the store's where there is no factory: its name, and its address at each. */
const listLevel = (factory: string | undefined, name: string, one: FactoryPlace, store: LevelTo) =>
  factory === undefined ? placeLevel(name, store) : factoryPlaceLevel(factory, name, one);

/** The levels above a run's page (`[id]`), its step's (`[id, 'steps', step]`) or that step's session's. */
function runLevels(factory: string | undefined, rest: readonly string[], tries: string | undefined) {
  const [runId = '', , step, session] = rest;
  const runs = listLevel(factory, 'Runs', 'runs', linkOptions({ to: '/runs' }));
  if (step === undefined) return [runs];
  const run: Level = {
    kind: 'run',
    name: runId,
    to:
      factory === undefined
        ? linkOptions({ to: '/runs/$runId', params: { runId } })
        : linkOptions({ to: '/factories/$factory/runs/$runId', params: { factory, runId } }),
  };
  return [runs, run, ...(session === undefined ? [] : [{ kind: 'thing', name: step, to: stepLink(factory, runId, step, tries) } as const])];
}

/** The levels above a workflow's page (`[from, workflow]`), its step's (`[from, workflow, step]`) or the page that edits that step. */
function workflowLevels(factory: string | undefined, rest: readonly string[], repo: string | undefined) {
  const [from = '', workflow = '', step, edit] = rest;
  const at = { ...(factory !== undefined && { factory }), ...(repo !== undefined && { repo }) };
  return [
    ...(factory === undefined ? [LIBRARY_LEVEL] : []),
    placeLevel('Workflows', workflowsLink(at)),
    ...(step === undefined ? [] : [{ kind: 'thing', name: workflow, to: workflowLink(at, from, workflow) } as const]),
    ...(step === undefined || edit === undefined
      ? []
      : [{ kind: 'thing', name: step, to: workflowLink(at, from, workflow, step) } as const]),
  ];
}

/** The levels above an agent's page or a skill's: the list it is in, under the Library at the store's level. */
function definitionLevels(factory: string | undefined, kind: 'agents' | 'skills') {
  const list =
    kind === 'agents'
      ? listLevel(factory, 'Agents', 'agents', linkOptions({ to: '/agents' }))
      : listLevel(factory, 'Skills', 'skills', linkOptions({ to: '/agents', hash: 'skills' }));
  return factory === undefined ? [LIBRARY_LEVEL, list] : [list];
}

/** The levels above a template's page: the Library and its Templates, or its Catalogs and the catalog that lists it. */
function templateLevels(template: string) {
  const { catalog } = sourceParts(template);
  if (catalog === undefined) return [LIBRARY_LEVEL, placeLevel('Templates', linkOptions({ to: '/templates' }))];
  return [
    LIBRARY_LEVEL,
    CATALOGS_LEVEL,
    { kind: 'thing', name: catalog, to: linkOptions({ to: '/catalogs/$catalog', params: { catalog } }) } as const,
  ];
}

/** The names of the Library's pages no tab names, by their path. */
const LIBRARY_PAGE_NAMES: Readonly<Record<string, string>> = { '/workflows': 'Workflows', '/agents': 'Agents' };

/**
 * The levels above the page of one thing, `rest` the segments of its path below its place's (`runs`, `inbox`, …) first segment; none
 * for a place's own page.
 */
function thingLevels(factory: string | undefined, first: string, rest: readonly string[], { repo, tries }: Kept) {
  const [one] = rest;
  if (one === undefined) return undefined;
  switch (first) {
    case 'runs':
      return runLevels(factory, rest, tries);
    case 'labels':
      return [placeLevel('Runs', linkOptions({ to: '/runs' }))];
    case 'inbox':
      return [listLevel(factory, 'Inbox', 'inbox', linkOptions({ to: '/inbox' }))];
    case 'proposals':
      return factory === undefined ? [] : [factoryPlaceLevel(factory, 'Proposals', 'proposals')];
    case 'workflows':
      return workflowLevels(factory, rest, repo);
    case 'agents':
      return definitionLevels(factory, one === 'skills' && factory === undefined ? 'skills' : 'agents');
    case 'skills':
      return definitionLevels(factory, 'skills');
    case 'templates':
      return templateLevels(one);
    case 'add-ons':
      return [LIBRARY_LEVEL, placeLevel('Add-ons', linkOptions({ to: '/add-ons' }))];
    case 'catalogs':
      return [LIBRARY_LEVEL, CATALOGS_LEVEL];
    default:
      return [];
  }
}

/**
 * What the head says of the page at `path`: the levels above it, each a link, after its factory, which the head draws first; and its name
 * where it is a place (a list, a tab, a page of settings), which the page then does not say again. A thing (a run, a card, a workflow, a
 * form that makes one) has no name here: its page says it, beside its state and its actions. The welcome and a factory's first folder,
 * which name themselves, have neither, and no more has an address no route has.
 *
 * @param path the address of the page
 * @param kept the repository and the tries the page's search names, kept in the links they belong to
 */
export function headOf(path: string, kept: Kept = {}) {
  const seat = seatOf(path);
  if (seat === undefined || under('/welcome')(path)) return { levels: [] } satisfies Head as Head;
  const factory = seatFactory(seat);
  const segments = path.split('/').filter(Boolean).map(segmentRead);
  const [first = '', ...rest] = factory === undefined ? segments : segments.slice(2);
  const above = thingLevels(factory, first, rest, kept);
  if (above !== undefined) return { levels: above } satisfies Head as Head;
  if (seat.level === 'factory') {
    if (first === 'first-folder') return { levels: [] } satisfies Head as Head;
    const settings = factoryPlaceLevel(seat.factory, 'Settings', 'settings');
    if (first === 'volume') return { levels: [settings] } satisfies Head as Head;
    if (first === 'roles') return { levels: [settings], name: 'Roles' } satisfies Head as Head;
    const name = seat.place === 'settings' ? 'Settings' : FACTORY_PLACES.find((one) => one.id === seat.place)?.label;
    return { levels: [], ...(name !== undefined && { name }) } satisfies Head as Head;
  }
  const inLibrary = LIBRARY_PAGE_NAMES[`/${first}`];
  if (inLibrary !== undefined) return { levels: [LIBRARY_LEVEL], name: inLibrary } satisfies Head as Head;
  const name = STORE_SEATS.find((one) => one.lights(path))?.name;
  return { levels: [], ...(name !== undefined && { name }) } satisfies Head as Head;
}
