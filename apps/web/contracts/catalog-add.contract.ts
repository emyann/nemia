/**
 * What Add asks of a catalog's item (`catalogAddAsk`, src/lib/catalogAdd.ts): the upgrade the Add sheet sends to the api's dry run, and
 * files with the digest of the plan that dry run answered, for one factory. Add is offered only on an item a factory can take from a
 * catalog: an add-on, or a block (a workflow, an agent or a skill) of a repository of packages; never a template, which makes a
 * factory, a plugin, or a skill of a skill repository, which the library installs. The item is attached by its address in the catalog,
 * `<name>@<catalog>` for an add-on and `<kind>/<name>@<catalog>` for a block, as `nemia factory upgrade --add-on` and `--block` take
 * it. A workflow given another name in the sheet is renamed (`renames`), the block keeping its identity; the starts the person ticks
 * are accepted (`accept`) in the same filing. The board decides nothing else: the dry run says what the change does and whether it is
 * held.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { CatalogItemKind, CatalogShape, FactoryUpgradeWrite } from 'objects';

/** A catalog's item as Add reads it: its kind and its name in the catalog. */
export type AddedItem = { readonly kind: CatalogItemKind; readonly name: string };

/** What the person chose in the sheet: the name the workflow takes in the factory, and the suggested starts ticked, by name. */
export type AddChoice = { readonly name: string; readonly accepted: readonly string[] };

/** Whether an item of `kind` in a catalog of `shape` is one a factory takes by an upgrade. */
const takeable = (shape: CatalogShape, kind: CatalogItemKind) =>
  shape === 'packages' && (kind === 'add-on' || kind === 'workflow' || kind === 'agent' || kind === 'skill');

/** The item's address in the catalog `catalog`, as an upgrade attaches it. */
const addressOf = (item: AddedItem, catalog: string) =>
  item.kind === 'add-on' ? item.name + '@' + catalog : item.kind + '/' + item.name + '@' + catalog;

/** The name the person gave: the sheet hands it over without the spaces around it. */
const givenName = (choice: AddChoice) => choice.name;

/** Whether the sheet renames the workflow: a workflow given a name, not empty, other than its own. */
const renamed = (item: AddedItem, choice: AddChoice) =>
  item.kind === 'workflow' && givenName(choice) !== '' && givenName(choice) !== item.name;

const catalogAddSpec = spec<
  (shape: CatalogShape, catalog: string, item: AddedItem, choice: AddChoice) => FactoryUpgradeWrite | null
>({
  requires: ({ input: [, catalog, item] }) => catalog.length > 0 && item.name.length > 0,
  ensures: {
    offeredExactlyWhenTakeable: {
      description: 'Add is offered exactly on an add-on or a block of a repository of packages',
      condition: ({ input: [shape, , item], output }) => (output !== null) === takeable(shape, item.kind),
    },
    attachesTheItemAlone: {
      description: 'Add attaches the item by its address in the catalog, and nothing else',
      condition: ({ input: [, catalog, item], output }) =>
        output === null ||
        (output.addOns !== undefined &&
          output.addOns.length === 1 &&
          output.addOns.every((one) => 'name' in one && one.name === addressOf(item, catalog))),
    },
    renamesOnlyARenamedWorkflow: {
      description: 'A workflow given another name is renamed to it, by its address; nothing else is renamed',
      condition: ({ input: [, catalog, item, choice], output }) =>
        output === null ||
        (renamed(item, choice)
          ? output.renames !== undefined &&
            output.renames.length === 1 &&
            output.renames.every((one) => one.block === addressOf(item, catalog) && one.name === givenName(choice))
          : output.renames === undefined),
    },
    acceptsWhatIsTicked: {
      description: 'The starts ticked are accepted in the same filing, in their order; none ticked asks none',
      condition: ({ input: [, , , choice], output }) =>
        output === null ||
        (choice.accepted.length === 0
          ? output.accept === undefined
          : output.accept !== undefined &&
            output.accept.length === choice.accepted.length &&
            output.accept.every((one, i) => one === choice.accepted.at(i))),
    },
    asksNothingElse: {
      description: 'Add asks no version, template, detach, decline, setting, digest or downgrade: the filing adds the digest',
      condition: ({ output }) =>
        output === null ||
        (output.to === undefined &&
          output.template === undefined &&
          output.detach === undefined &&
          output.decline === undefined &&
          output.sets === undefined &&
          output.plan === undefined &&
          output.downgrade === undefined),
    },
  },
});

/** `catalogAddAsk`'s type, which the code takes: it then imports nothing of tsverify. */
export type CatalogAddAskOf = Implementation<typeof catalogAddSpec>;
