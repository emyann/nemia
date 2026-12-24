import type { AddOnToMove, FactoryUpgradeWrite } from 'objects';

/**
 * The upgrade `ask` with the add-ons `moves` moved in it too, each sent back as the api gave it.
 * @param ask What the upgrade asks.
 * @param moves The add-ons a refused preview named, none to leave the ask as it is.
 */
export const withMoves = (ask: FactoryUpgradeWrite, moves: readonly AddOnToMove[]) =>
  moves.length === 0 ? ask : { ...ask, addOns: [...(ask.addOns ?? []), ...moves.map((one) => one.given)] };
