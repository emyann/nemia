/**
 * The chip a step's page shows, kept in its address (`?chip=<chip>`): validated by the step's two routes (`chipSearch`), written by a
 * press or a link (`setChip`), and how each chip is written: a thing the step takes, by who made it (`inChip`), a chip of its closeout's
 * view, by its key (`outChip`), one Nemia adds beside those (`ownChip`, told apart by a `+` from any node an author names), the thing the
 * step makes, whichever chip holds it (`thingChip`), and the page's own views (`PAGE_VIEWS`). A chip the page does not offer is the page's
 * to pass over (`chipShown`). Pure.
 */
import type { OwnChip } from '../../contracts/step-chips.contract.ts';

/**
 * The page's own views, each opened by a link of its own: the step's full report, who asked for each field of its closeout, what it was
 * told, and what its gate asks.
 */
export const PAGE_VIEWS = { report: 'report', fields: 'fields', told: 'told', gate: 'gate' } as const;

/**
 * A step's route's `chip`: a value that is a word, and nothing else.
 * @param search The route's search, as the router hands it.
 */
export const chipSearch = (search: Record<string, unknown>) =>
  (typeof search.chip === 'string' && search.chip !== '' ? { chip: search.chip } : {}) satisfies { chip?: string } as { chip?: string };

/**
 * `search` with the page on `chip`, every other key of it kept; on none, its `chip` left out.
 * @param search The page's search.
 * @param chip The chip to show, or null for the page's first.
 */
export function setChip<S extends { chip?: string }>(search: S, chip: string | null) {
  const { chip: _was, ...rest } = search;
  return (chip === null ? rest : { ...rest, chip }) as S;
}

/**
 * The chip of a thing the step takes.
 * @param from The step that made it, or null where the run was handed it.
 * @param thing The thing.
 */
export const inChip = (from: string | null, thing: string) => `in:${from ?? ''}/${thing}`;

/** What a node that decides or waits shows on a chip of its own, before any of a closeout: its route, or its conditions. */
export type NodeChip = 'route' | 'conditions';

/**
 * The chip of a part of the closeout's view.
 * @param key The part's key in the view.
 */
export const outChip = (key: string) => `out:${key}`;

/** What a link asks for by the thing's name alone. */
const THING = 'thing:';

/**
 * The thing the step makes, as a link asks for it where it cannot say which chip holds it: the closeout may not be read there.
 * @param thing The thing; null for a step that names none, whose page opens on its first chip.
 */
export const thingChip = (thing: string | null) => (thing === null ? undefined : `${THING}${thing}`);

/**
 * The thing `chip` asks for by name (`thingChip`); null for any other chip.
 * @param chip The chip the address names.
 */
export const thingOf = (chip: string) => (chip.startsWith(THING) ? chip.slice(THING.length) : null);

/**
 * The chip of what a closeout hands on beside its fields.
 * @param of What it is of.
 */
export const ownChip = (of: OwnChip['of'] | NodeChip) => `out:+${of}`;
