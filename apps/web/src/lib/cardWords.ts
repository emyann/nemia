import type { StepView } from './runView';

/** What a card node's list says it did, card by card, as the run's record has it. */
type CardsSent = Extract<NonNullable<StepView['sent']>, { cards: unknown }>['cards'];

/** The word for each thing a card node did to a card; every other act left the card as it was. */
const DONE = { create: 'filed', patch: 'amended', delete: 'removed' } as const;

/**
 * What a card node did, in words: how many cards it filed, amended and removed, how many a person declined at the gate, how many were
 * refused, and how many it left, in that order, each said only where there is one ("removed 4 cards", "filed 3 cards, left 1").
 *
 * @param cards what the node did to each card of its list
 */
export const cardsWords = (cards: CardsSent) => {
  const counts = new Map<string, number>();
  for (const { act } of cards) {
    const word = act in DONE ? DONE[act as keyof typeof DONE] : act === 'declined' || act === 'refused' ? act : 'left';
    counts.set(word, (counts.get(word) ?? 0) + 1);
  }
  const said = ['filed', 'amended', 'removed', 'declined', 'refused', 'left'].flatMap((word) => {
    const n = counts.get(word);
    return n === undefined ? [] : [{ word, n }];
  });
  if (said.length === 0) return 'no card';
  return said.map(({ word, n }, at) => (at === 0 ? `${word} ${n} ${n === 1 ? 'card' : 'cards'}` : `${word} ${n}`)).join(', ');
};
