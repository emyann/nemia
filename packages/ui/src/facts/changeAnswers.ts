/**
 * What a person has said so far of the changes a step proposes, before the approval that sends it (`changeSaid`, proved by
 * `contracts/change-answers.contract.ts`), and what an approval sends of it: the changes declined (`declinedOf`), those that widen access
 * said yes to (`acceptedOf`), and those it still waits on (`unansweredOf`). Pure.
 */
import type { ChangeSaid } from '../../contracts/change-answers.contract.ts';
import type { ViewChanges } from './viewParts.ts';

export type { ChangeAnswers, ChangeWord } from '../../contracts/change-answers.contract.ts';

/** The changes, none where there is none to answer. */
type Listed = ViewChanges | null | undefined;

/**
 * The answers once `word` is said of a change: in the one list that word is for, and in no other.
 * @param answers What was said so far.
 * @param key The change, by its key (`keyOf`).
 * @param word Yes, no, or null for nothing any more.
 */
export const changeSaid: ChangeSaid = (answers, key, word) => {
  const { declined, accepted } = answers;
  const others = (keys: readonly string[]) => keys.filter((one) => one !== key);
  return {
    declined: word === 'no' ? [...others(declined), key] : others(declined),
    accepted: word === 'yes' ? [...others(accepted), key] : others(accepted),
  };
};

/**
 * The key of a change among the rows: its node and its name.
 * @param c The change.
 */
export const keyOf = (c: { node: string; name: string }) => `${c.node}/${c.name}`;

/**
 * Whether a change widens access: a definition item the machinery judged so. Such a row starts unanswered and takes a Yes or a No.
 * @param c The change.
 */
export const widens = (c: { widenedBy: readonly string[] | null }) => (c.widenedBy?.length ?? 0) > 0;

/**
 * What an approval sends of the changes declined: each by its node and name, in the gate's order; none where nothing was, so every change
 * stands as a yes.
 * @param changes The changes the gate lists, none where it lists none.
 * @param declined The keys of those declined.
 */
export const declinedOf = (changes: Listed, declined: readonly string[]) =>
  (changes ?? []).filter((c) => declined.includes(keyOf(c))).map(({ node, name }) => ({ node, name }));

/**
 * What an approval sends of the changes accepted: each widening change said yes to, by its node and name, in the gate's order.
 * @param changes The changes the gate lists, none where it lists none.
 * @param accepted The keys of the widening changes said yes to.
 */
export const acceptedOf = (changes: Listed, accepted: readonly string[]) =>
  (changes ?? []).filter((c) => widens(c) && accepted.includes(keyOf(c))).map(({ node, name }) => ({ node, name }));

/**
 * The widening changes neither accepted nor declined: while any is left, Approve waits.
 * @param changes The changes the gate lists, none where it lists none.
 * @param declined The keys of those declined.
 * @param accepted The keys of the widening changes said yes to.
 */
export const unansweredOf = (changes: Listed, declined: readonly string[], accepted: readonly string[]) =>
  (changes ?? []).filter((c) => widens(c) && !accepted.includes(keyOf(c)) && !declined.includes(keyOf(c))).map(keyOf);
