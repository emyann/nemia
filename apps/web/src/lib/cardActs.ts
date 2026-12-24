import type { CardAct } from 'objects';

/** What each act is counted under. */
type Kind = 'changed' | 'in place' | 'skipped' | 'declined' | 'refused';

/** What a card node did to one card, in plain words: the verbs it carried out, the cards already in place, and those it left. */
export const CARD_ACT_WORDS: Record<CardAct, { words: string; kind: Kind }> = {
  create: { words: 'filed', kind: 'changed' },
  patch: { words: 'edited', kind: 'changed' },
  delete: { words: 'removed', kind: 'changed' },
  filed: { words: 'already filed', kind: 'in place' },
  patched: { words: 'already edited', kind: 'in place' },
  gone: { words: 'skipped: no longer there', kind: 'skipped' },
  own: { words: "skipped: the run's own card", kind: 'skipped' },
  started: { words: 'skipped: a run has started it', kind: 'skipped' },
  written: { words: 'skipped: edited since the step read it', kind: 'skipped' },
  declined: { words: 'declined at the gate', kind: 'declined' },
  refused: { words: 'refused', kind: 'refused' },
};

/**
 * What a card node did to its cards, counted: `2 changed, 1 skipped, 1 declined`; cards already in place from an earlier pass are said
 * as such.
 * @param cards The acts the node's record holds, one for each card.
 */
export const cardActsText = (cards: readonly { act: CardAct }[]) => {
  const count = (kind: Kind) => cards.filter((c) => CARD_ACT_WORDS[c.act].kind === kind).length;
  const parts = [
    [count('changed'), 'changed'],
    [count('in place'), 'already in place'],
    [count('skipped'), 'skipped'],
    [count('declined'), 'declined'],
    [count('refused'), 'refused'],
  ] as const;
  return parts
    .filter(([n]) => n > 0)
    .map(([n, words]) => `${n} ${words}`)
    .join(', ');
};
