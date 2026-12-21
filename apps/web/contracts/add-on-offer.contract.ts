/**
 * What an add-on's page offers each factory in its Factories panel (`addOnOffer`, src/lib/addOnOffer.ts), off the factory's record as
 * the factories list reads it: nothing where the factory is made by hand, since only a template's factory takes an add-on; Remove,
 * with the version it holds, where its template already has the add-on; else Add. Each press sends the upgrade's ask it carries to
 * the api's dry run, `addOns: [{ name }]` to attach or `detach: [name]` to detach, and the board decides nothing more: the dry run says
 * what the change does.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { FactoryUpgradeWrite } from 'objects';

/** An add-on a factory's template has, as its record says it: its name and the version it is pinned to. */
export type HeldAddOn = { readonly name: string; readonly version: string };

/** A factory as the offer reads it: the template it is made from with its add-ons, or null for one made by hand. */
export type OfferedFactory = { readonly template: { readonly addOns?: readonly HeldAddOn[] } | null };

/**
 * What the row offers: `none`, no press, the factory made by hand; `add`, the press that asks to attach it; `remove`, the version it
 * holds and the press that asks to detach it.
 */
export type AddOnOffer =
  | { readonly kind: 'none' }
  | { readonly kind: 'add'; readonly ask: FactoryUpgradeWrite }
  | { readonly kind: 'remove'; readonly version: string; readonly ask: FactoryUpgradeWrite };

/** The first add-on of the factory's template named `name`, or undefined where it has none. */
const heldOf = (name: string, factory: OfferedFactory) => (factory.template?.addOns ?? []).find((one) => one.name === name);

const addOnOfferSpec = spec<(name: string, factory: OfferedFactory) => AddOnOffer>({
  requires: ({ input: [name] }) => name.length > 0,
  ensures: {
    noneExactlyWhenHandMade: {
      description: 'A factory made by hand is offered nothing, and every factory made from a template is offered a press',
      condition: ({ input: [, factory], output }) => (output.kind === 'none') === (factory.template === null),
    },
    removeExactlyWhenHeld: {
      description: "Remove is offered exactly where the factory's template has the add-on",
      condition: ({ input: [name, factory], output }) => (output.kind === 'remove') === (heldOf(name, factory) !== undefined),
    },
    removeSaysHeldVersion: {
      description: 'Remove says the version the factory holds',
      condition: ({ input: [name, factory], output }) =>
        output.kind === 'remove' ? output.version === heldOf(name, factory)?.version : true,
    },
    addAsksAttachAlone: {
      description: 'Add asks to attach the add-on by its name, and asks nothing else',
      condition: ({ input: [name], output }) =>
        output.kind === 'add'
          ? output.ask.addOns !== undefined &&
            output.ask.addOns.length === 1 &&
            'name' in output.ask.addOns[0] &&
            output.ask.addOns[0].name === name &&
            output.ask.detach === undefined &&
            output.ask.to === undefined &&
            output.ask.template === undefined &&
            output.ask.sets === undefined &&
            output.ask.plan === undefined &&
            output.ask.downgrade === undefined
          : true,
    },
    removeAsksDetachAlone: {
      description: 'Remove asks to detach the add-on by its name, and asks nothing else',
      condition: ({ input: [name], output }) =>
        output.kind === 'remove'
          ? output.ask.detach !== undefined &&
            output.ask.detach.length === 1 &&
            output.ask.detach[0] === name &&
            output.ask.addOns === undefined &&
            output.ask.to === undefined &&
            output.ask.template === undefined &&
            output.ask.sets === undefined &&
            output.ask.plan === undefined &&
            output.ask.downgrade === undefined
          : true,
    },
  },
});

/** What an add-on's page offers one factory, from the add-on's name and the factory's record. */
export type AddOnOfferOf = Implementation<typeof addOnOfferSpec>;
