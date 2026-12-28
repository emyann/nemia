/**
 * What a gate's one press says it will do: how each listed change stands as the person has answered so far (`standingOf`), what the
 * press answers and carries out (`pressOf`), both proved by apps/web/contracts/gate-press.contract.ts, and the words it is given
 * (`pressWords`).
 */
import type { GatePress, PressOf, StandingOf } from '../../contracts/gate-press.contract.ts';
import type { FilesPress } from 'ui/facts/gateOwed';

export type { GatePress } from '../../contracts/gate-press.contract.ts';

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
 * every one of them is a new card, and whether it holds what comes next.
 * @param questions Whether the step asks questions.
 * @param changes The changes the gate lists, each as it stands.
 * @param asks What the step asks around its gate: an open wait with steps behind the gate holds them.
 */
export const pressOf: PressOf = (questions, changes, asks) => {
  const holds = asks.some((a) => a.kind === 'wait' && a.state === 'open' && a.before.length > 0);
  const standing = changes.filter((c) => c.standing === 'yes');
  if (!changes.some((c) => c.standing === 'yes')) return { answers: questions, act: 'none', count: standing.length, holds };
  const cards = changes.every((c) => c.standing !== 'yes' || (c.kind === 'Card' && c.action === 'create'));
  return { answers: questions, act: cards ? 'file' : 'change', count: standing.length, holds };
};

/** What a press does, joined as a sentence says it: `Answer, approve and hold`. */
const listed = (acts: readonly string[]) => (acts.length > 1 ? `${acts.slice(0, -1).join(', ')} and ${acts.at(-1)}` : acts.join(''));

/**
 * The words of the press, around the count it carries out, which rolls when an answer changes it: `Approve and file`, 2, `cards`, and
 * `Approve, file`, 2, `cards and hold` where it holds what comes next. A press that carries out nothing has no count and no words after it.
 * One that declines a file sends the work back, and does nothing else.
 * @param press What the press does (`pressOf`).
 * @param files What it does of the files the gate asks about (`filesPress`).
 */
export const pressWords = (press: GatePress, files: FilesPress = 'approve') => {
  if (files === 'send-back') return { before: 'Send back', count: null, after: '' };
  const approves = press.answers ? ['Answer', 'approve'] : ['Approve'];
  if (press.act === 'none') return { before: listed([...approves, ...(press.holds ? ['hold'] : [])]), count: null, after: '' };
  const [act, one] = press.act === 'file' ? ['file', 'card'] : ['make', 'change'];
  return {
    before: press.holds ? [...approves, act].join(', ') : listed([...approves, act]),
    count: press.count,
    after: `${press.count === 1 ? one : `${one}s`}${press.holds ? ' and hold' : ''}`,
  };
};
