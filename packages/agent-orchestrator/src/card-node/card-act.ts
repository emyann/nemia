/**
 * What an applying node does to one card item of its list: file it, write it, remove it, or skip it and say why. Pure, proved by
 * `contracts/card-act.contract.ts`; the node's pass is `card-node.verb.ts`.
 */
import type { CardAct as ContractAct, CardActOf, CardVerb } from '../../contracts/card-act.contract.ts';
import type { CardAct, ChangeAction } from 'objects';

/**
 * The contract's words are exactly objects' (`CARD_ACTS`, `CHANGE_ACTIONS`), which tsverify cannot import: a word added to one and not the
 * other is no `true`. `declined` and `refused` are the node's own, and never asked of the contract: a person said no before the card was
 * read, or the card's factory did as the act was carried out.
 */
export const CARD_WORDS_ARE_OBJECTS: [Exclude<CardAct, 'declined' | 'refused'>, ChangeAction] extends [ContractAct, CardVerb]
  ? [ContractAct, CardVerb] extends [Exclude<CardAct, 'declined' | 'refused'>, ChangeAction]
    ? true
    : never
  : never = true;

/**
 * The act due on one card item of an applying node's list.
 * @param ask The card as the node reads it now: the item's action, whether a card stands at the name, whether it is the run's own or
 * started, the version the step read and the one it stands at, and whether it already reads as the patch makes it.
 */
export const cardActOf: CardActOf = (ask) => {
  if (ask.verb === 'create') return ask.there ? 'filed' : 'create';
  if (!ask.there) return 'gone';
  if (ask.own) return 'own';
  if (ask.started) return 'started';
  if (ask.verb === 'patch' && ask.reads) return 'patched';
  if (ask.versionNow !== ask.versionRead) return 'written';
  return ask.verb;
};
