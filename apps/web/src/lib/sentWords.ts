import type { StepView } from './runView';
import { CARD_ACT_WORDS } from './cardActs.ts';

/** What a node sent, as the run's record has it: a run, runs, a card, or what a card node did to its list; absent where it sent nothing. */
type Sent = StepView['sent'];

/** What a card node's list says it did, card by card, as the run's record has it. */
type CardsSent = Extract<NonNullable<StepView['sent']>, { cards: unknown }>['cards'];

/**
 * The word for each thing a card node did to a card; every other act left the card as it was. A card `filed` is the node's own from an
 * earlier pass, its name made of the run, the node and the item, so it is filed as one filed now is.
 */
const DONE = { create: 'filed', filed: 'filed', patch: 'amended', delete: 'removed' } as const;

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

/** The kinds of act that did nothing to a card: a person said no to it, it was refused, or the node left it. */
const NOTHING_DONE: ReadonlySet<string> = new Set(['skipped', 'declined', 'refused']);

/** Whether a card node had definitions on its list. */
const hasDefinitions = (sent: Extract<NonNullable<Sent>, { cards: unknown }>) => (sent.proposals ?? []).length > 0;

/** Whether every card of a card node is one it filed, on this pass or an earlier one, so their number alone says what it did. */
const allFiled = (cards: CardsSent) => cards.every((one) => one.act === 'create' || one.act === 'filed');

/** A number of things in words: "no run", "1 run", "5 runs". */
const countWords = (n: number, one: 'card' | 'run') => (n === 0 ? `no ${one}` : `${n} ${one}${n === 1 ? '' : 's'}`);

/**
 * Whether a node that acts on a list ran and did nothing: its list was empty, or every card of it was skipped, declined or refused. One
 * with a card already in place from an earlier pass, or with a definition, did something.
 * @param sent What the node sent; undefined for a step that sent nothing.
 */
export const sentNothing = (sent: Sent) => {
  if (sent === undefined) return false;
  if ('runs' in sent) return sent.runs.length === 0;
  return 'cards' in sent && !hasDefinitions(sent) && sent.cards.every((one) => NOTHING_DONE.has(CARD_ACT_WORDS[one.act].kind));
};

/**
 * How many a node that acts on a list made: the runs it started, or the cards it filed, on this pass or an earlier one, 0 for one that
 * only amended, removed or left cards. Null for any other step, and for one that has not acted.
 * @param sent What the node sent; undefined for a step that sent nothing.
 */
export const sentCount = (sent: Sent) => {
  if (sent === undefined) return null;
  if ('runs' in sent) return sent.runs.length;
  return 'cards' in sent ? sent.cards.filter((one) => one.act === 'create' || one.act === 'filed').length : null;
};

/**
 * What a node did to its list, as a sentence says it: "started 5 runs", "filed 1 card", "no run", or what it did to its cards
 * (`cardsWords`). Null where its state's word says it: any other step, and a node that had definitions and no card.
 * @param sent What the node sent; undefined for a step that sent nothing.
 */
export const sentSaid = (sent: Sent) => {
  if (sent === undefined) return null;
  if ('runs' in sent) return sent.runs.length === 0 ? countWords(0, 'run') : `started ${countWords(sent.runs.length, 'run')}`;
  return 'cards' in sent && (sent.cards.length > 0 || !hasDefinitions(sent)) ? cardsWords(sent.cards) : null;
};

/**
 * What a node made of its list, as the word under it: "5 runs", "1 card", "no card", and the longer words (`cardsWords`) where a card
 * node did more than file. Null where its state's word says it, as `sentSaid`.
 * @param sent What the node sent; undefined for a step that sent nothing.
 */
export const sentMade = (sent: Sent) => {
  const said = sentSaid(sent);
  if (said === null || sent === undefined) return null;
  if ('runs' in sent) return countWords(sent.runs.length, 'run');
  return 'cards' in sent && allFiled(sent.cards) ? countWords(sent.cards.length, 'card') : said;
};

/** A piece of what a node sent: words, or the run or card they name, which the page links. */
type SentPiece = string | { readonly run: string } | { readonly card: string };

/**
 * What a node sent, in a few words and by name where it is one thing: "started" and the run, "sent" and the card, else what it did to its
 * list (`sentSaid`), or how many definitions it sent where it had no card. The run's page and the runs list both say it from here.
 * @param sent What the node sent.
 */
export const sentPieces = (sent: NonNullable<Sent>) => {
  if ('run' in sent) return ['started', { run: sent.run }] satisfies SentPiece[];
  if ('card' in sent) return ['sent', { card: sent.card }] satisfies SentPiece[];
  const definitions = 'cards' in sent ? (sent.proposals ?? []).length : 0;
  return [sentSaid(sent) ?? `sent ${definitions} ${definitions === 1 ? 'definition' : 'definitions'}`] satisfies SentPiece[];
};
