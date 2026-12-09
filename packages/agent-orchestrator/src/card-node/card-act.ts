/**
 * What a card node does to one card of its list: file it, write it, remove it, or skip it and say why. Pure, proved by
 * `contracts/card-act.contract.ts`; the node's pass is `card-node.verb.ts`.
 */
import type { CardActOf } from '../../contracts/card-act.contract.ts';

/**
 * The act due on one card of a card node's list.
 * @param ask The card as the node reads it now: the node's verb, whether a card stands at the name, whether it is the run's own or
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
