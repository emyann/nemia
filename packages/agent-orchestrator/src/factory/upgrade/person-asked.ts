import type { CatalogTrust } from 'objects';
import type { FactoryAddOn } from '../factory.ts';
import type { AddOnMove } from '../applied/packages.ts';
import { personAskedOf } from './person-files.ts';

/**
 * Whether the packages an upgrade or a make takes are from a catalog nobody vouched for, and it runs something new: a person's alone to
 * file (`personAskedOf`). A catalog's add-on carries its pin, so one whose catalog was removed still counts.
 *
 * @param moves - how the add-ons change; one detached is not taken
 * @param addOns - the add-ons wanted, by whose name a move is found
 * @param runs - whether it runs something new on the machine, or gives a step a key of a Secret
 * @param template - the template it takes: whether it is a catalog's (`from`) and its catalog's trust label now; none where it takes
 * no template
 */
export const movesPersonOnly = (
  moves: readonly AddOnMove[],
  addOns: readonly FactoryAddOn[],
  runs: boolean,
  template?: { readonly from?: unknown; readonly trust: CatalogTrust | null },
) =>
  personAskedOf({
    packages: [
      ...(template === undefined ? [] : [{ catalog: template.from !== undefined, trust: template.trust }]),
      ...moves.flatMap((move) =>
        move.to === undefined
          ? []
          : [{ catalog: addOns.find((one) => one.name === move.name)?.from !== undefined, trust: move.trust ?? null }],
      ),
    ],
    runs,
  });
