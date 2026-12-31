import type { CatalogTrust } from 'objects';
import type { FactoryAddOn } from '../factory.ts';
import type { AddOnMove } from '../applied/packages.ts';
import { givesSecretsWrite, runsOrGiven, type Installed } from './installed.ts';
import { personAskedOf } from './person-files.ts';

/**
 * Whether an upgrade or a make is a person's alone to file: it brings a role that sets the factory's Secrets, or a binding of one, from
 * wherever it comes (`givesSecretsWrite`); or its packages are from a catalog nobody vouched for, and it runs something new, or gives a
 * step, a check or a program a key of a Secret (`personAskedOf`). A catalog's add-on carries its pin, so one whose catalog was removed
 * still counts.
 *
 * @param moves - how the add-ons change; one detached is not taken
 * @param addOns - the add-ons wanted, by whose name a move is found
 * @param installs - what it installs beyond what the factory had
 * @param template - the template it takes: whether it is a catalog's (`from`) and its catalog's trust label now; none where it takes
 * no template
 */
export const movesPersonOnly = (
  moves: readonly AddOnMove[],
  addOns: readonly FactoryAddOn[],
  installs: Installed | undefined,
  template?: { readonly from?: unknown; readonly trust: CatalogTrust | null },
) =>
  givesSecretsWrite(installs) ||
  personAskedOf({
    packages: [
      ...(template === undefined ? [] : [{ catalog: template.from !== undefined, trust: template.trust }]),
      ...moves.flatMap((move) =>
        move.to === undefined
          ? []
          : [{ catalog: addOns.find((one) => one.name === move.name)?.from !== undefined, trust: move.trust ?? null }],
      ),
    ],
    runs: runsOrGiven(installs),
  });
