/**
 * The refusal of an upgrade whose template does not render (`unrenderedRefusal`), pure: its add-ons only have to move too, said as data a
 * client sends back and as the one line that previews it with them; an add-on no move settles; a setting refused; or the template's own
 * problems.
 */
import type { StatusCause } from 'objects';
import type { Args } from '../../command/command.ts';
import { Invalid } from '../../refusal/refusal.ts';
import { givenOf } from '../../template/door/templates.ts';
import type { Unrendered } from '../applied/applied.verb.ts';
import { movesListed, movesOffered, type AddOnFault } from '../applied/pins.ts';
import type { Factory } from '../factory.ts';
import { askedWords, previewWords, textOf } from './words-given.ts';

/** An upgrade that does not render: the factory, the version, the template's source, the words asked, and how its refusal speaks. */
type UnrenderedAsked = { factory: Factory; to: string; source: string; args: Args; verb: string; notDone: string };

/** The code of the cause each fault is: a move to make, an add-on not there, or one that is wrong. */
const CAUSE = {
  Moved: 'AddOnMoved',
  Unread: 'FieldValueNotFound',
  Changed: 'FieldValueInvalid',
  Unfit: 'FieldValueInvalid',
} as const satisfies Record<AddOnFault['standing'], StatusCause['reason']>;

/** The words of `fault` with what to do of one that does not fit: another version, or none of it, detached where `held` has it. */
const faultWords = (fault: AddOnFault, held: readonly { name: string }[]) =>
  fault.standing === 'Unfit'
    ? `${fault.message} Take a version of ${fault.name} that fits, or ${held.some((one) => one.name === fault.name) ? `go without it with --detach ${fault.name}` : 'leave it out'}.`
    : fault.message;

/**
 * The refusal of the upgrade `asked`, which does not render as `read` says.
 * @param asked The upgrade: its factory, version, template and words, and the verb and last sentence of its refusals.
 * @param read Why it does not render.
 */
export function unrenderedRefusal(asked: UnrenderedAsked, read: Unrendered) {
  const { factory, to, source, args, verb, notDone } = asked;
  const about = { kind: 'Factory', name: factory.name } as const;
  if (read.addOns === undefined) {
    const { length } = read.problems;
    const hint = read.settingRefused ? '; give a parameter the version requires with --set <key>=<value>' : '';
    return new Invalid({
      message: `${verb}: ${source} does not render ${factory.name} at ${to}, with ${length} problem${length === 1 ? '' : 's'}${hint}:\n${read.problems.join('\n')}\n${notDone}`,
      details: read.settingRefused ? { ...about, causes: [{ reason: 'FieldValueInvalid', field: 'settings' }] } : about,
    });
  }
  const held = factory.template?.addOns ?? [];
  const said = read.addOns.faults.map((one) => ({ one, message: faultWords(one, held) }));
  const causes = said.map(({ one, message }) => ({ reason: CAUSE[one.standing], field: `addOns[${one.name}]`, message }));
  const moves = movesOffered(read.addOns);
  if (!moves.length)
    return new Invalid({
      message: `${verb}: ${factory.name}'s add-ons do not go with ${source} ${to}:\n${said.map(({ message }) => message).join('\n')}\n${notDone}`,
      details: { ...about, causes },
    });
  const line = previewWords(factory.name, { to: textOf(args, 'to'), words: askedWords(args, source), moves });
  return new Invalid({
    message: `${verb}: ${factory.name} at ${source} ${to} needs ${moves.length === 1 ? 'this add-on' : 'these add-ons'} moved too: ${movesListed(moves)}. Preview it with ${moves.length === 1 ? 'it' : 'them'}: ${line}\n${notDone}`,
    details: {
      ...about,
      causes,
      addOns: moves.map(({ name, from, to: now, source: at }) => ({ name, from, to: now, given: givenOf(at) })),
    },
  });
}
