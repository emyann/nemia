/**
 * What a gate's one press says it will do: how each listed change stands as the person has answered so far (`standingOf`), what the
 * press answers and carries out (`pressOf`), both proved by apps/web/contracts/gate-press.contract.ts, and the words it is given
 * (`pressWords`).
 */
import type { GatePress, PressOf, StandingOf } from '../../contracts/gate-press.contract.ts';

export type { GatePress, PressChange, Standing } from '../../contracts/gate-press.contract.ts';

/**
 * How a listed change stands: declined, still to be answered where it widens access, or a yes.
 * @param widens Whether the change widens access, so it needs a yes or a no.
 * @param declined Whether the person declined it.
 * @param accepted Whether the person said yes to it, which only a widening change takes.
 */
export const standingOf: StandingOf = (widens, declined, accepted) => {
  if (declined) return 'no';
  return widens && !accepted ? 'open' : 'yes';
};

/**
 * What the press does: whether it answers questions, and how many of the changes that stand as a yes it carries out, as cards filed where
 * every one of them is a new card.
 * @param asks Whether the step asks questions.
 * @param changes The changes the gate lists, each as it stands.
 */
export const pressOf: PressOf = (asks, changes) => {
  const standing = changes.filter((c) => c.standing === 'yes');
  if (!changes.some((c) => c.standing === 'yes')) return { answers: asks, act: 'none', count: standing.length };
  const cards = changes.every((c) => c.standing !== 'yes' || (c.kind === 'Card' && c.action === 'create'));
  return { answers: asks, act: cards ? 'file' : 'change', count: standing.length };
};

/**
 * The words of the press, around the count it carries out, which rolls when an answer changes it: `Approve and file`, 2, `cards`. A press
 * that carries out nothing has no count and no words after it.
 * @param press What the press does (`pressOf`).
 */
export const pressWords = (press: GatePress) => {
  const verb = press.answers ? 'Answer and approve' : 'Approve';
  if (press.act === 'none') return { before: verb, count: null, after: '' };
  const [act, one] = press.act === 'file' ? ['file', 'card'] : ['make', 'change'];
  return { before: `${verb}${press.answers ? ',' : ' and'} ${act}`, count: press.count, after: press.count === 1 ? one : `${one}s` };
};
