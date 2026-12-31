/**
 * The chips of a step's page: what it takes (In), what a node decided or waits on and what its closeout hands on (Out), and which of them
 * is shown, read from the run's graph, the closeout's view and the names it is handed, never from what a step or a field is called. The
 * view's own chips are the one rule in `objects` (`viewChipsOf`); which is shown, which holds a thing, Nemia's own, the note of what was
 * left out and the page's title are proved by `contracts/step-chips.contract.ts`. Pure.
 */
import { defaultViewOf, viewChipsOf } from 'objects';
import type { ChipHolding, ChipShown, LeftOutOf, OwnChip, OwnChipsOf, StepTitleOf } from '../../contracts/step-chips.contract.ts';
import { inChip, outChip, ownChip, thingOf, type NodeChip } from './chipAddress.ts';
import { conditionsShownOf, routeShownOf } from './nodeFacts.ts';
import type { RunDetail, StepView } from './runView.ts';
import { anyUnnamed, type PartGave } from './stepPart.ts';
import { stepTakesOf } from './stepSide.ts';
import type { ServedView, View } from 'ui/facts/viewParts';

/**
 * The chip the page shows: the one its address asks for where the page offers it, else the first of what the step hands out; none where it
 * hands out nothing.
 * @param asked The chip the address asks for, or null.
 * @param offered Every chip the page offers.
 * @param outs Those of what the step hands out, in order.
 */
export const chipShown: ChipShown = (asked, offered, outs) => (asked !== null && offered.includes(asked) ? asked : (outs.at(0) ?? null));

/**
 * The chip that holds a thing or a field, else the first; none of none.
 * @param chips The chips, each with what it holds.
 * @param sought The thing or the field looked for.
 */
export const chipHolding: ChipHolding = (chips, sought) =>
  chips.find((chip) => chip.holds.includes(sought))?.key ?? chips.at(0)?.key ?? null;

/**
 * The chip the address asks for: as it is written, or, where it names the thing the step makes, the one that holds it.
 * @param asked The chip the address names, or null.
 * @param outs The chips of what the step hands out, each with what it holds.
 */
export const chipSought = (asked: string | null, outs: Parameters<ChipHolding>[0]) => {
  const thing = asked === null ? null : thingOf(asked);
  return thing === null ? asked : chipHolding(outs, thing);
};

/**
 * The chips Nemia adds after the view's own, for what a closeout hands on beside its fields: by how many replies, files and values it
 * has, and whether the view draws its files already.
 * @public tsverify proves it through this export.
 */
export const ownChipsOf: OwnChipsOf = ({ replies, files, filesDrawn, values }) => [
  ...(replies > 0 ? [{ of: 'replies' as const, count: replies }] : []),
  ...(files > 0 && !filesDrawn ? [{ of: 'files' as const, count: files }] : []),
  ...(values > 0 ? [{ of: 'values' as const, count: values }] : []),
];

/**
 * The declared fields no chip draws, by name: those given empty and those not given.
 * @param fields The declared fields, in the schema's order.
 */
export const leftOutOf: LeftOutOf = (fields) => ({
  empty: fields.filter((f) => f.given && f.empty).map((f) => f.name),
  missing: fields.filter((f) => !f.given).map((f) => f.name),
});

/**
 * The page's title: the closeout's summary, else the served message of a node that runs no session; null for its name and its state.
 */
export const stepTitleOf: StepTitleOf = ({ summary, message, session }) => summary ?? (session ? null : message);

/** A thing the step takes: its chip, its name, the step that made it (null where the run was handed it) and where that is, in words. */
export type InChip = { readonly key: string; readonly thing: string; readonly maker: string | null; readonly source: string };

/**
 * A chip of what the step hands out: its key, its name, how many it counts, what a link finds it by, and what it draws: nodes of the
 * view, or, `of`, what Nemia adds: the node's own, before the closeout's, or what a closeout hands on beside its fields, after them.
 */
export type OutChip = {
  readonly key: string;
  readonly name: string;
  readonly count: number | null;
  readonly holds: readonly string[];
  readonly nodes: readonly string[];
  readonly of: OwnChip['of'] | NodeChip | null;
};

/** The field a node of a view is of, by its key: none for a node of no field. */
const fieldOf = (key: string) => (key.startsWith('field:') ? [key.slice('field:'.length)] : []);

/** The keys of the nodes at `keys` and of every node they hold. */
const within = (view: View, keys: readonly string[]) => {
  const seen = new Set<string>();
  const next = [...keys];
  for (let key = next.pop(); key !== undefined; key = next.pop()) {
    if (seen.has(key)) continue;
    seen.add(key);
    next.push(...(view.elements[key]?.children ?? []));
  }
  return [...seen];
};

/**
 * The view of the closeout `step` shows: as the api serves it, or, on a read that left it out, Nemia's default view of its fields. Null
 * with no closeout.
 * @param step The step, as the run's view has it.
 */
export function closeoutViewOf(step: StepView) {
  const closeout = step.closeout;
  if (closeout === null) return null;
  const served = closeout.view as ServedView | undefined;
  if (served !== undefined) return served;
  const fields = Object.entries(closeout.schema).map(([name, schema]) => ({
    name,
    schema,
    shape: closeout.shapes?.[name] ?? null,
    value: closeout.output[name],
  }));
  const drawn = defaultViewOf(
    fields,
    closeout.questions.map((q) => q.field),
  );
  return { ...drawn, source: 'default' } satisfies ServedView;
}

/**
 * The chip of what a node decided or waits on, before any its closeout gives: a condition's `route`, or a wait's `conditions` with how many
 * there are. None for any other step, nor for an earlier try of a condition, whose route is not served.
 * @param run The run, for its graph.
 * @param step The step, as the run's view has it.
 */
export function nodeChipsOf(run: Pick<RunDetail, 'graph'>, step: StepView) {
  const conditions = conditionsShownOf(step);
  const own: { of: NodeChip; count: number | null }[] = [
    ...(routeShownOf(run, step) === null ? [] : [{ of: 'route' as const, count: null }]),
    ...(conditions === null ? [] : [{ of: 'conditions' as const, count: conditions.length }]),
  ];
  return own.map(({ of, count }) => ({ key: ownChip(of), name: of, count, holds: [], nodes: [], of })) satisfies OutChip[];
}

/**
 * The chips of what `step` hands out: its closeout's view read as chips, then Nemia's own. None before it signs off. A thing that has a
 * field of its own name is held by that field's chip alone.
 * @param step The step, as the run's view has it.
 * @param gave What it gave, as its part's model has it.
 */
export function outChipsOf(step: StepView, gave: PartGave | 'none') {
  const closeout = step.closeout;
  const view = closeoutViewOf(step);
  if (closeout === null || view === null) return [];
  const thing = step.spec?.produces ?? null;
  const viewed: OutChip[] = viewChipsOf(view, closeout.output, thing).map((chip) => ({
    key: outChip(chip.key),
    name: chip.name,
    count: chip.count,
    holds: within(view, chip.nodes).flatMap(fieldOf),
    nodes: chip.nodes,
    of: null,
  }));
  const named = thing === null || viewed.some((chip) => chip.holds.includes(thing));
  const files = gave === 'none' ? 0 : gave.files.length;
  const unnamed = gave === 'none' || !anyUnnamed(gave.unnamed) ? 0 : Math.max(1, gave.unnamed.count);
  const own = ownChipsOf({
    replies: closeout.replies?.length ?? 0,
    files: files + unnamed,
    filesDrawn: unnamed === 0 && within(view, [view.root]).some((key) => view.elements[key]?.type === 'Files'),
    values: closeout.values.length,
  });
  return [
    ...viewed.map((chip) => (named || chip.key !== outChip(view.root) ? chip : { ...chip, holds: [thing, ...chip.holds] })),
    ...own.map(({ of, count }) => ({ key: ownChip(of), name: of, count, holds: [], nodes: [], of })),
  ] satisfies OutChip[];
}

/**
 * The chips of what `step` takes, one for each thing and who made it.
 * @param run The run, for its graph.
 * @param step The step.
 */
export const inChipsOf = (run: RunDetail, step: StepView) =>
  stepTakesOf(run, step).map(({ thing, from, line }) => {
    const maker = line === 'brief' ? null : from;
    return { key: inChip(maker, thing), thing, maker, source: from };
  }) satisfies InChip[];
