/**
 * What the board says of a join and of each of its parts, off what the api serves of it (`RunStepJoin`). The api says whether a part needs
 * the person; this only words it, in place of the api's own line (`words`), which names each run by its id.
 */
import { joinCountWords, type RunStepJoin } from 'objects';
import type { JoinSaysPart, PartSaysOf } from '../../contracts/join-says.contract.ts';
import type { Frozen } from 'ui/facts/frozen';
import { PART_WORDS } from './words.ts';

/** A join as a page reads it off its step. */
export type JoinRead = Frozen<Pick<RunStepJoin, 'done' | 'released' | 'of' | 'parts' | 'passedAt'>>;

/** A part that needs the person: its name, why in words, and its run, null where the store has none to open. */
export type PartNeeding = { readonly part: string; readonly words: string; readonly run: string | null };

/** Why a part that needs the person does: its own run asks them first, whatever its status says besides. */
const whyOf = ({ standing, state }: JoinSaysPart) => {
  if (standing === 'missing') return standing;
  if (state !== 'waiting' && (standing === 'failed' || standing === 'cancelled')) return standing;
  return 'waits' as const;
};

/** How the bar of a part that needs nobody is drawn. */
const barOf = ({ standing, on }: JoinSaysPart) => {
  if (standing === 'succeeded') return 'done' as const;
  if (standing === 'released') return 'rest' as const;
  if (on === 'work') return 'alive' as const;
  return on === 'condition' ? ('half' as const) : ('todo' as const);
};

/**
 * What is said of one part of a join: why it needs the person, whether its run opens, and how its bar is drawn.
 * @param part The part, as the api serves it.
 */
export const partSays: PartSaysOf = (part) => ({
  why: part.needsYou ? whyOf(part) : null,
  opens: part.standing !== 'missing',
  bar: part.needsYou ? 'yours' : barOf(part),
});

/**
 * The parts of a join that need the person, in the order of the split; none once it has passed.
 * @param join The join, as its step serves it; undefined for a step that is none, or that has started no part yet.
 */
export const partsNeeding = (join: JoinRead | undefined) =>
  (join === undefined || join.passedAt !== null ? [] : join.parts).flatMap((part) => {
    const { why, opens } = partSays(part);
    return why === null ? [] : [{ part: part.part, words: PART_WORDS[why], run: opens ? part.run : null } satisfies PartNeeding];
  });

/**
 * How far a join is, as short as a figure at its glyph's side: `3/5`, the parts done of all.
 * @param join The join, as its step serves it.
 */
export const joinFigure = (join: Pick<JoinRead, 'done' | 'of'>) => (join.of === 0 ? '0' : `${join.done}/${join.of}`);

/**
 * How far a join is, then each part that needs the person: `3 of 5 done, api needs you`, as a reader hears it.
 * @param join The join, as its step serves it.
 */
export const joinSaid = (join: JoinRead) =>
  [joinCountWords(join), ...partsNeeding(join).map((need) => `${need.part} ${need.words}`)].join(', ');

/**
 * The join a run waits at, off its step; undefined where it waits at none.
 * @param run The run: the join it waits at, by its step, and its steps.
 */
export const joinAt = (run: {
  readonly joining?: { readonly step: string } | null;
  readonly steps: ReadonlyArray<{ readonly name: string; readonly join?: JoinRead }>;
}) => (run.joining ? run.steps.find((step) => step.name === run.joining?.step)?.join : undefined);
