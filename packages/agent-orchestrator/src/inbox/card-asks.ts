/**
 * The runs of a card's work that wait on a person (`cardAsks`, whose laws are contracts/card-asks.contract.ts'), so a card says which run
 * to go to, a part of a split among them. Pure: inbox.verb.ts reads what each run asks.
 */
import { waitsOnAPerson } from 'objects';
import type { CardAsksOf, CardAsksRun } from '../../contracts/card-asks.contract.ts';

/**
 * What a run that waits on a person asks at its join: the runs of the parts it asks about (`stopped`), and whether it asks something
 * `besides`, at another step.
 */
export type JoinAsks = { readonly stopped: readonly string[]; readonly besides: boolean };

/** A run of a card's work, as `cardAsks` is handed it off the listing. */
type WorkRun = {
  readonly id: string;
  readonly phase: CardAsksRun['phase'];
  readonly startedBy?: { readonly part?: string } | undefined;
  readonly joinAsks?: JoinAsks;
};

/**
 * The runs of a card's work to go to for what waits on a person, each with the part it was started for, in the order of the work.
 * @param runs The runs of the card's work, read by `asksRead`.
 */
export const cardAsks: CardAsksOf = (runs) =>
  runs.filter((r) => r.stopped || (waitsOnAPerson(r.phase) && !r.stoodFor)).map(({ run, part }) => ({ run, part }));

/**
 * Each run of a card's work as `cardAsks` reads it: whether a join of the work asks about it, and whether what it asks itself is about
 * such parts alone, every one of them a run of the work to go to.
 * @param runs The runs of the card's work, in the order they were started.
 */
export const asksRead = (runs: readonly WorkRun[]) => {
  const work = new Set(runs.map((r) => r.id));
  const stopped = new Set(runs.flatMap((r) => r.joinAsks?.stopped ?? []));
  return runs.map(({ id, phase, startedBy, joinAsks }) => ({
    run: id,
    part: startedBy?.part ?? null,
    phase,
    stopped: stopped.has(id),
    stoodFor: joinAsks !== undefined && !joinAsks.besides && joinAsks.stopped.length > 0 && joinAsks.stopped.every((run) => work.has(run)),
  })) satisfies CardAsksRun[];
};
