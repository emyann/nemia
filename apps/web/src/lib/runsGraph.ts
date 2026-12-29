/**
 * The rules of the graph of the runs in flight: the links between runs, which of them are drawn and what each says, what stands behind a
 * run, which count a run is in and how many parts it has still to start, each proved by `contracts/runs-graph.contract.ts` but
 * `behindOf` (`test/runs-graph.test.ts`); and the scene built from them, what the canvas draws. Pure.
 */
import { isPending, RUN_OUTCOMES } from 'objects';
import type {
  Behind,
  CountedAs,
  GraphLink,
  LinkDrawn,
  LinkInto,
  LinkSaysOf,
  LinksInto,
  LinkSays,
  LinkSource,
  PartsToCome,
  RunCount,
  Way,
} from '../../contracts/runs-graph.contract.ts';
import type { LightCount } from '../../contracts/runs-graph-light.contract.ts';
import { judged, type RunView, type UnjudgedRun } from './api/judged.ts';
import type { RunClock, RunOutcome } from './api/runs.ts';
import { standingOf } from './factory.ts';
import { nowOf } from './runWords.ts';
import { ENDED, STANDING } from './words.ts';

export type { GraphLink, LinkSays } from '../../contracts/runs-graph.contract.ts';

/**
 * The links into a run from the runs the graph draws, one a run before it: a hold where one waits for that run, else its wait on it, else
 * that it started this one.
 * @param run The run, by the runs it names.
 * @param drawn The ids of the runs the graph draws, each once.
 * @public tsverify proves it through this export.
 */
export const linksInto: LinksInto = (run, drawn) =>
  drawn
    .filter((id) => id !== run.id && (run.after.includes(id) || run.holdUntil.includes(id) || run.startedBy === id))
    .map(
      (id) => ({ from: id, kind: run.holdUntil.includes(id) ? 'held' : run.after.includes(id) ? 'after' : 'started' }) satisfies LinkInto,
    );

/**
 * Whether a link is drawn: a hold always, any other only where no longer way says the same.
 * @param kind Why the two runs are linked.
 * @param ways The longer ways between them.
 * @public tsverify proves it through this export.
 */
export const linkDrawn: LinkDrawn = (kind, ways) =>
  kind === 'held' || !ways.some((way) => !way.comesBack && (kind === 'started' || way.waits));

/**
 * What a link says, by the run it leaves.
 * @param kind Why the two are linked, or that it leads to parts not started.
 * @param source The run the link leaves: whether it is over and succeeded, and its tone.
 * @public tsverify proves it through this export.
 */
export const linkSays: LinkSaysOf = (kind, source) => {
  if (kind === 'toCome') return 'toCome';
  if (source.over) return source.succeeded ? 'done' : 'failed';
  if (source.tone === 'failure') return 'failed';
  if (source.tone === 'yours') return 'yours';
  return source.tone === 'alive' ? 'atWork' : 'waits';
};

/**
 * The count a run is in, none once it is over.
 * @param run Whether the run is over, and the tone of what it does now.
 * @public tsverify proves it through this export.
 */
export const countedAs: CountedAs = (run) => {
  if (run.over) return null;
  return run.tone === 'rest' ? 'waits' : run.tone;
};

/**
 * How many parts a node of a run's graph has still to start: the count its edges serve, none once it has acted.
 * @param node The node: its kind, whether it acts once for each item of a list, its step's phase, and its edges' counts.
 * @public tsverify proves it through this export.
 */
export const partsToCome: PartsToCome = (node) =>
  node.kind === 'workflow' && node.each && isPending(node.phase) ? (node.counts.find((count) => count !== null) ?? 0) : 0;

/**
 * What stands behind each run, however far the links lead; a run never stands behind itself.
 * @param links The links, from the run before to the one behind.
 */
export function behindOf(links: readonly GraphLink[]) {
  const next = new Map<string, string[]>();
  for (const { from, to } of links) next.set(from, [...(next.get(from) ?? []), to]);
  const behind = [...next].map(([run, first]) => {
    const seen = new Set(first);
    for (const id of seen) for (const further of next.get(id) ?? []) seen.add(further);
    seen.delete(run);
    return [run, [...seen]] as const;
  });
  return Object.fromEntries(behind) satisfies Behind as Behind;
}

/** Whether `id` stands behind `run`. */
const stands = (behind: Behind, run: string, id: string) => behind[run]?.includes(id) === true;

/** Whether a link is a wait: any but a start, after which both runs go on at once. */
const isWait = (link: GraphLink) => link.kind !== 'started';

/**
 * The links that are drawn, each that a longer way does not say already (`linkDrawn`): a way through a third run, its waits followed by
 * waits alone.
 * @param links Every link between the runs.
 */
export function drawnOf(links: readonly GraphLink[]) {
  const all = behindOf(links);
  const waits = behindOf(links.filter(isWait));
  return links.filter((link) => {
    if (link.kind === 'toCome') return true;
    const followed = link.kind === 'started' ? all : waits;
    const ways = links
      .filter((first) => first.from === link.from && first.to !== link.to && stands(all, first.to, link.to))
      .map(
        (first) =>
          ({
            waits: isWait(first) && stands(waits, first.to, link.to),
            comesBack: stands(followed, first.to, link.from) || stands(followed, link.to, first.to),
          }) satisfies Way,
      );
    return linkDrawn(link.kind, ways);
  });
}

/** A run of the graph that could not be read, by its id, and why. */
export type UnreadRun = { readonly id: string; readonly unread: string };

/** A run as the graph draws it: a list's, or one read by name, which has no clock and, where it waits on a person, no date of it. */
export type GraphRun = RunView & { readonly clock?: RunClock | null; readonly waitingSince?: string | null };

/**
 * A run's place on the graph: the run, null where it could not be read (`unread` says why), what it does now, how many wait behind it, the
 * counts it is in, and its `chain`: all that stands behind it over every link, a start's and its parts to come among them.
 */
export type SceneRun = {
  readonly id: string;
  readonly run: GraphRun | null;
  readonly unread: string | null;
  readonly source: LinkSource;
  readonly behind: number;
  readonly counts: readonly LightCount[];
  readonly chain: readonly string[];
};

/**
 * A list of parts a run is to start: the step whose closeout holds it, null where the run froze none that makes it, the closeout's field,
 * and how many parts it has.
 */
export type SceneParts = { readonly maker: string | null; readonly field: string; readonly count: number };

/** The parts a run has still to start, folded in one: its id on the graph, the run's, how many, and the lists they are in. */
export type SceneFold = { readonly id: string; readonly of: string; readonly count: number; readonly lists: readonly SceneParts[] };

/** A link as it is drawn: its id, and what it says of the run it leaves, `unknown` where that run could not be read. */
export type SceneLink = GraphLink & { readonly id: string; readonly says: LinkSays | 'unknown' };

/** What the canvas draws: the runs, the parts to come, the links, the ids of the runs in each count, and how many parts are to come. */
export type GraphScene = {
  readonly runs: readonly SceneRun[];
  readonly folds: readonly SceneFold[];
  readonly links: readonly SceneLink[];
  readonly counts: Readonly<Record<LightCount, readonly string[]>> & { readonly toCome: number };
};

/** The runs a run names, by what links them. */
const linkedOf = (run: RunView) => ({
  id: run.id,
  after: run.after,
  holdUntil: run.holdUntil,
  startedBy: run.startedBy?.run ?? null,
});

/** `ids` each once, in their order by name. */
const once = (ids: readonly string[]) => [...new Set(ids)].sort();

/**
 * The runs the open runs name that are not among them, by their ids, each once: those the graph reads by name.
 * @param open The open runs, as the list answers them.
 */
export function neededOf(open: ReadonlyArray<GraphRun | UnjudgedRun>) {
  const here = new Set(open.map((run) => run.id));
  const named = open
    .filter((run) => judged(run))
    .flatMap((run) => {
      const { after, holdUntil, startedBy } = linkedOf(run);
      return [...after, ...holdUntil, ...(startedBy === null ? [] : [startedBy])];
    });
  return once(named.filter((id) => !here.has(id)));
}

/** Whether a run read by name is over: it neither waits on a person, joins its parts nor runs. */
const isOver = (run: RunView) => {
  const standing = standingOf(run);
  return standing === STANDING.finished || standing === ENDED.cancelled.word;
};

/** How a run that is over ended, by its phase; one whose phase is no end failed. */
const outcomeOf = (run: RunView) => (RUN_OUTCOMES.find((outcome) => outcome === run.phase) ?? 'failed') satisfies RunOutcome;

/** A run of the scene before what links it is known. */
type Placed = Omit<SceneRun, 'behind' | 'counts' | 'chain'>;

/** An open run of the list, or one the list could not judge, which nothing is known of but that it is open. */
const openPlaced = (run: GraphRun | UnjudgedRun) =>
  (judged(run)
    ? { id: run.id, run, unread: null, source: { over: false, succeeded: false, tone: nowOf(run)?.tone ?? 'rest' } }
    : { id: run.id, run: null, unread: run.unjudged, source: { over: false, succeeded: false, tone: 'rest' } }) satisfies Placed;

/** A run read by name: over with the end its phase says, or open still, since a label's filter leaves open runs out of the list. */
const namedPlaced = (named: RunView | UnreadRun) => {
  if ('unread' in named) return { ...named, run: null, source: { over: false, succeeded: false, tone: 'rest' } } satisfies Placed;
  if (!isOver(named)) return openPlaced(named);
  const outcome = outcomeOf(named);
  return {
    id: named.id,
    run: { ...named, state: 'finished', outcome },
    unread: null,
    source: { over: true, succeeded: outcome === 'succeeded', tone: 'rest' },
  } satisfies Placed;
};

/** The lists of parts the run has still to start, one a node that starts them: each names the handoff it is in, which one step makes. */
const listsOf = (run: RunView) =>
  run.graph.nodes.flatMap<SceneParts>((node) => {
    const counts = run.graph.edges.flatMap((edge) =>
      edge.to === node.name && (edge.kind === 'after' || edge.kind === 'route') ? [edge.count ?? null] : [],
    );
    const phase = run.steps.find((step) => step.name === node.name)?.phase ?? 'pending';
    const count = partsToCome({ kind: node.kind, each: node.forEach !== undefined, phase, counts });
    if (count === 0 || node.forEach === undefined) return [];
    const dot = node.forEach.indexOf('.');
    const maker = run.steps.find((step) => step.spec?.produces === node.forEach?.slice(0, dot));
    return [{ maker: maker?.name ?? null, field: node.forEach.slice(dot + 1), count }];
  });

/** The counts a run is in: what it does now, none where it could not be read, since nothing says what it does, and whether it is linked. */
const countsOf = ({ id, run, source }: Placed, linked: ReadonlySet<string>) => {
  const does: RunCount | null = run === null ? null : countedAs(source);
  return [...(does === null ? [] : [does]), ...(linked.has(id) ? [] : ['lone' as const])] satisfies LightCount[];
};

/** A part still to start: its title, and the numbers in its list, from 1, of the parts it comes after. */
export type PartListed = { readonly title: string; readonly after: readonly number[] };

/** Whether a value is a part as a closeout's list holds it, of what is read here: its name, its title and the names it comes after. */
const isPart = (value: unknown): value is { name: string; title: string; after: readonly string[] } => {
  if (typeof value !== 'object' || value === null || !('name' in value) || !('title' in value) || !('after' in value)) return false;
  const { name, title, after } = value;
  return typeof name === 'string' && typeof title === 'string' && Array.isArray(after) && after.every((one) => typeof one === 'string');
};

/**
 * A closeout's list of parts in its order, which is the order they start in; null where the value is no such list, or a part comes after
 * one that is not in it.
 * @param value The field's value, as the closeout holds it.
 */
export function partsListed(value: unknown) {
  if (!Array.isArray(value) || !value.every(isPart)) return null;
  const listed = value.map(({ title, after }) => ({
    title,
    after: after.map((name) => value.findIndex((part) => part.name === name) + 1),
  }));
  return listed.some(({ after }) => after.includes(0)) ? null : (listed satisfies PartListed[]);
}

/**
 * What the graph draws of the open runs and of those they name: each run with what waits behind it, the parts each open run has still to
 * start in one fold, the links no longer way says, and the runs of each count. A run nothing links is counted as not linked.
 * @param open The open runs, as the list answers them.
 * @param named The runs they name that are not among them, each read by name, or why it could not be.
 */
export function sceneOf(open: ReadonlyArray<GraphRun | UnjudgedRun>, named: ReadonlyArray<RunView | UnreadRun>) {
  const placed: Placed[] = [...open.map(openPlaced), ...named.map(namedPlaced)].sort((a, b) => (a.id < b.id ? -1 : 1));
  const drawn = placed.map((run) => run.id);
  const folds = placed.flatMap(({ id, run, source }) => {
    const lists = run === null || source.over ? [] : listsOf(run);
    return lists.length > 0 ? [{ id: `${id}/to-come`, of: id, count: lists.reduce((sum, list) => sum + list.count, 0), lists }] : [];
  });
  const links: GraphLink[] = [
    ...placed.flatMap(({ id, run }) => (run === null ? [] : linksInto(linkedOf(run), drawn).map((link) => ({ ...link, to: id })))),
    ...folds.map((fold) => ({ from: fold.of, to: fold.id, kind: 'toCome' as const })),
  ];
  const waiting = behindOf(links.filter((link) => isWait(link) && link.kind !== 'toCome'));
  const chains = behindOf(links);
  const leaves = new Map(placed.map((run) => [run.id, run]));
  const shown = drawnOf(links).flatMap((link) => {
    const from = leaves.get(link.from);
    if (!from) return [];
    const says = from.run === null ? ('unknown' as const) : linkSays(link.kind, from.source);
    return [{ ...link, id: `${link.from}>${link.to}`, says }];
  });
  const linked = new Set(shown.flatMap((link) => [link.from, link.to]));
  const runs = placed.map((run) => ({
    ...run,
    behind: run.source.over ? 0 : (waiting[run.id]?.length ?? 0),
    counts: countsOf(run, linked),
    chain: chains[run.id] ?? [],
  }));
  const idsIn = (count: LightCount) => runs.filter((run) => run.counts.includes(count)).map((run) => run.id);
  return {
    runs,
    folds,
    links: shown,
    counts: {
      yours: idsIn('yours'),
      alive: idsIn('alive'),
      waits: idsIn('waits'),
      failure: idsIn('failure'),
      lone: idsIn('lone'),
      toCome: folds.reduce((sum, fold) => sum + fold.count, 0),
    },
  } satisfies GraphScene;
}
