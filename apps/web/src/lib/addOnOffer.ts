/**
 * What an add-on's page offers each factory in its Factories panel: Remove, with the version it holds, where its template has the
 * add-on, else Add, a factory made by hand included (its first add-on puts it on the blank template, which the dry run says). Pure;
 * proved by `contracts/add-on-offer.contract.ts`.
 */
import type { AddOnOfferOf } from '../../contracts/add-on-offer.contract';

/**
 * The offer of the add-on `name` to the factory `factory`.
 * @param name The add-on's name.
 * @param factory The factory's record: the template it is made from with its add-ons, or null.
 */
export const addOnOffer: AddOnOfferOf = (name, factory) => {
  const held = (factory.template?.addOns ?? []).find((one) => one.name === name);
  return held === undefined
    ? { kind: 'add', ask: { addOns: [{ name }] } }
    : { kind: 'remove', version: held.version, ask: { detach: [name] } };
};
