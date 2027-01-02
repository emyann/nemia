/**
 * The refusal of an upgrade whose template does not render (`unrenderedRefusal`), pure: its add-ons only have to move too, an add-on no
 * move settles, a setting refused, or the template's own problems. Its message says why alone, and its ways out are data
 * (`src/fixes/upgrade-fixes.ts`).
 */
import type { StatusCause } from 'objects';
import type { Args } from '../../command/command.ts';
import { moveFixes, pickedFixes, settingFixes, stuckFixes, type UpgradeAsked } from '../../fixes/index.ts';
import { Invalid, NotFound } from '../../refusal/refusal.ts';
import { catalogNamed, sourceGiven } from '../../template/door/templates.ts';
import { isMoved, movesListed, movesOffered, problemsSaid, type AddOnFault, type AddOnsUnready, type Unrendered } from '../applied/pins.ts';
import type { SettingRefused } from '../applied/settings.ts';
import type { Factory } from '../factory.ts';
import { attachGiven, setsGiven } from './words-given.ts';

/**
 * An upgrade that does not render: the factory, the version, the template's source, the words asked and the call to make again, the add-ons
 * the version's declaration attaches, and how its refusal speaks.
 */
type UnrenderedAsked = {
  factory: Factory;
  to: string;
  source: string;
  args: Args;
  call: UpgradeAsked['call'];
  picks: readonly string[];
  verb: string;
  notDone: string;
};

/** The code of the cause each fault is: a move to make, an add-on not there, or one that is wrong. */
const CAUSE = {
  Moved: 'AddOnMoved',
  Renamed: 'AddOnMoved',
  Unread: 'FieldValueNotFound',
  Changed: 'FieldValueInvalid',
  Unfit: 'FieldValueInvalid',
} as const satisfies Record<AddOnFault['standing'], StatusCause['reason']>;

/** The code of an upgrade's settings refused: a value none of those its setting lists, where that is all that is wrong; else invalid. */
const settingsReason = (refused: readonly SettingRefused[]) =>
  refused.length > 0 && refused.every((one) => one.why === 'Unlisted') ? 'FieldValueNotSupported' : 'FieldValueInvalid';

/** The ways out of the add-ons at fault: those a move settles, where moving them is all that is left, else each one no move settles. */
function addOnFixes(asked: UnrenderedAsked, unready: AddOnsUnready) {
  const about = { factory: asked.factory.name, call: asked.call };
  const moves = movesOffered(unready);
  if (moves.length > 0)
    return moveFixes(
      about,
      moves.map(({ source }) => ({ source, block: catalogNamed(source)?.block !== undefined })),
    );
  const attached = attachGiven(asked.args).map(sourceGiven);
  const held = new Set([...(asked.factory.template?.addOns ?? []).map((one) => one.name), ...asked.picks]);
  return stuckFixes(
    about,
    unready.faults.flatMap((fault) => {
      if (isMoved(fault)) return [];
      const { name, source, from, standing } = fault;
      return [{ name, source, from, standing, detaches: held.has(name) && !attached.includes(source) }];
    }),
  );
}

/**
 * The refusal of the upgrade `asked`, which does not render as `read` says.
 * @param asked The upgrade: its factory, version, template and words, and the verb and last sentence of its refusals.
 * @param read Why it does not render.
 */
export function unrenderedRefusal(asked: UnrenderedAsked, read: Unrendered) {
  const { factory, to, source, args, call, picks, verb, notDone } = asked;
  const about = { kind: 'Factory', name: factory.name } as const;
  if (read.addOns === undefined) {
    const { settingsRefused } = read;
    const problems = problemsSaid(read);
    const { length } = problems;
    const upgrade = { factory: factory.name, call };
    return new Invalid({
      message: `${verb}: ${source} does not render ${factory.name} at ${to}, with ${length} problem${length === 1 ? '' : 's'}:\n${problems.join('\n')}\n${notDone}`,
      details: {
        ...about,
        ...(settingsRefused === undefined ? {} : { causes: [{ reason: settingsReason(settingsRefused), field: 'settings' }] }),
        remedies: [...settingFixes(upgrade, setsGiven(args), settingsRefused ?? []), ...pickedFixes(upgrade, picks)],
      },
    });
  }
  const { faults } = read.addOns;
  const causes = faults.map(({ name, standing, message }) => ({ reason: CAUSE[standing], field: `addOns[${name}]`, message }));
  const remedies = addOnFixes(asked, read.addOns);
  const moves = movesOffered(read.addOns);
  if (!moves.length)
    return new Invalid({
      message: `${verb}: ${factory.name}'s add-ons do not go with ${source} ${to}:\n${faults.map(({ message }) => message).join('\n')}\n${notDone}`,
      details: { ...about, causes, remedies },
    });
  return new Invalid({
    message: `${verb}: ${factory.name} at ${source} ${to} needs ${moves.length === 1 ? 'this add-on' : 'these add-ons'} moved too: ${movesListed(moves)}.\n${notDone}`,
    details: { ...about, causes, remedies },
  });
}

/** An add-on a version's declaration attaches, with the words it was picked by, empty for one always attached. */
type Pick = { readonly name: string; readonly when: string };

/**
 * What says a version's declaration attaches `picks`.
 * @param source The template's source.
 * @param picks The add-ons it attaches.
 */
export const picksSaid = (source: string, picks: readonly Pick[]) =>
  `The declaration of ${source} attaches ${picks.map((one) => (one.when ? `${one.name} (${one.when})` : one.name)).join(', ')} on this upgrade.`;

/**
 * `error` as the refusal of an add-on nobody typed: where it says one of `picks` is not there, it says the declaration names it, and its
 * way out is the upgrade without it, since no name typed would change the pick. Any other error as it is.
 * @param asked The factory and the call refused.
 * @param source The template's source.
 * @param picks The add-ons its declaration attaches.
 * @param error What refused them.
 */
export function unpickedRefusal<E>(asked: UpgradeAsked, source: string, picks: readonly Pick[], error: E) {
  if (!(error instanceof NotFound)) return error;
  const missing = picks.filter((one) => one.name === error.details?.name);
  if (!missing.length) return error;
  const remedies = pickedFixes(
    asked,
    missing.map((one) => one.name),
  );
  return new NotFound({ message: `${error.message}\n${picksSaid(source, missing)}`, details: { ...error.details, remedies } });
}
