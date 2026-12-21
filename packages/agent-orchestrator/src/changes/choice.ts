/**
 * What a person's answers at a gate do to the changes a step proposed, proved by `contracts/change-choice.contract.ts`: the applying node
 * applies the items the person did not decline, except a widening one no one accepted, and records the declined ones; `nemia approve`
 * refuses answers that name no listed item, a widening item left unanswered, and one accepted by no person, before it writes anything.
 * Pure.
 */
import type { AnswersRefused, ChangesChosen } from '../../contracts/change-choice.contract.ts';

/**
 * Whether the node applies, declines or leaves each item of its list, in the list's order.
 * @param items The node's list, each item by its name and whether it widens access.
 * @param answers The names the approval accepted and declined for this node.
 */
export const changesChosen: ChangesChosen = (items, answers) =>
  items.map((it) =>
    answers.declined.includes(it.name) ? 'decline' : it.widens && !answers.accepted.includes(it.name) ? 'unanswered' : 'apply',
  );

/**
 * The first reason an approval's answers are refused, naming the item, or null where they are taken.
 * @param items Every item listed behind the gate, each by its node, name and whether it widens access.
 * @param answers The items the approval accepts and declines.
 * @param byPerson Whether a person gives the approval.
 */
export const answersRefused: AnswersRefused = (items, answers, byPerson) => {
  const named = (list: readonly { node: string; name: string }[], i: { node: string; name: string }) =>
    list.some((a) => a.node === i.node && a.name === i.name);
  const unlisted = [...answers.accepted, ...answers.declined].find((a) => !named(items, a));
  if (unlisted !== undefined) return { reason: 'Unlisted', node: unlisted.node, name: unlisted.name };
  const twice = answers.accepted.find((a) => named(answers.declined, a));
  if (twice !== undefined) return { reason: 'Twice', node: twice.node, name: twice.name };
  const left = items.find((i) => i.widens && !named(answers.accepted, i) && !named(answers.declined, i));
  if (left !== undefined) return { reason: 'Unanswered', node: left.node, name: left.name };
  const taken = items.find((i) => i.widens && named(answers.accepted, i));
  if (taken !== undefined && !byPerson) return { reason: 'NotPerson', node: taken.node, name: taken.name };
  return null;
};
