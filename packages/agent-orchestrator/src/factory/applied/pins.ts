/**
 * How a factory's pinned add-ons stand against what their places hold now, pure: one add-on (`pinStanding`), what is next for all of them
 * (`addOnsNext`), each fault as data with its words (`AddOnFault`), and the moves to offer where moving them is all that is left
 * (`movesOffered`). The reads are `add-ons.verb.ts`'s, and what a refusal or a condition says of them is its writer's.
 */
import type { AddOnFiles, AddOnsNext, AddOnsNextOf, PinStanding, PinStandingOf } from '../../../contracts/add-on-pins.contract.ts';
import type { Problem } from '../../template/door/templates.ts';
import type { SettingsDeclared } from '../../setting/setting.ts';
import type { KeySettings } from '../apply/template-keys.ts';
import type { FactoryAddOn } from '../factory.ts';
import type { SettingRefused } from './settings.ts';

/**
 * An add-on whose place holds another version than the factory has, or whose place is gone and an add-on kept beside it declares it was
 * this one (`now`, its name): what an upgrade that names `source` moves.
 */
export type MovedAddOn = { name: string; source: string; from: string; to: string; message: string; way: string } & (
  | { standing: 'Moved' }
  | { standing: 'Renamed'; now: string }
);

/**
 * An add-on that stops a factory's template being assembled, with why in words (`message`), and what to do of it in words, for a reader
 * that is offered no fix (`way`, none for one that does not fit, which `faultWords` says): one moved, or one no move settles, changed
 * under its version, not read, or, read as pinned, with no place in the template or beside another add-on (`Unfit`).
 */
export type AddOnFault =
  | MovedAddOn
  | {
      name: string;
      source: string;
      standing: Exclude<PinStanding, 'Held' | MovedAddOn['standing']> | 'Unfit';
      from: string;
      message: string;
      way: string;
    };

/** The add-ons that stop a factory's template being assembled, those no move settles first, and what is next for them. */
export type AddOnsUnready = { next: Exclude<AddOnsNext, 'Assemble'>; faults: readonly AddOnFault[] };

/**
 * What a render answers where it does not render: every problem a line, with the template's name and version where they were read, the
 * add-ons at fault where they are why, the settings refused where they are, and the settings it and the workflows offered beside it
 * declare, with those that write the factory's own keys (`settingsWriting`), where the template itself reads.
 */
export type Unrendered = {
  problems: string[];
  version?: string;
  name?: string;
  addOns?: AddOnsUnready;
  settingsRefused?: readonly SettingRefused[];
  settings?: { readonly declared: SettingsDeclared; readonly offered: SettingsDeclared };
  keySettings?: KeySettings;
};

/**
 * What a refusal says is wrong with a template that does not render, a line each: a setting refused says its cause alone, its way out
 * being the refusal's (`settingFixes`).
 * @param read Why it does not render.
 */
export const problemsSaid = (read: Pick<Unrendered, 'problems' | 'settingsRefused'>) =>
  read.settingsRefused?.map((one) => one.message) ?? read.problems;

/**
 * How a pinned add-on stands now that its place is read.
 * @param pin The add-on as the factory pinned it.
 * @param now What its place holds now; null where it is gone or holds no add-on that passes its check.
 * @param renamed Whether an add-on kept beside it declares it was this one.
 */
export const pinStanding: PinStandingOf = (pin, now, renamed) => {
  if (now === null) return renamed ? 'Renamed' : 'Unread';
  if (now.version !== pin.version) return 'Moved';
  return now.digest === pin.digest ? 'Held' : 'Changed';
};

/**
 * What is next for a factory whose add-ons stand so: settle one no move settles, move those that moved or were renamed, or assemble.
 * @param standings How each of its add-ons stands.
 */
export const addOnsNext: AddOnsNextOf = (standings) => {
  if (standings.some((one) => one === 'Changed' || one === 'Unread')) return 'Settle';
  return standings.some((one) => one === 'Moved' || one === 'Renamed') ? 'Move' : 'Assemble';
};

/** An add-on that took the name of another: its name, where it is taken from, and its version. */
type Successor = { readonly name: string; readonly source: string; readonly version: string };

/** What reading a pinned add-on from its place gave: its files, or why it does not read, with the add-on it was renamed to where one is. */
export type PinRead = { readonly now: AddOnFiles } | { readonly now: null; readonly why: string; readonly renamed?: Successor };

/** Whether what a pinned add-on read as says it was renamed. */
const renamedIn = (read: PinRead) => read.now === null && read.renamed !== undefined;

/**
 * Whether a move settles `fault`: the add-on is at another version, or under another name.
 * @param fault The add-on that stops a factory's template being assembled.
 */
export const isMoved = (fault: AddOnFault): fault is MovedAddOn => fault.standing === 'Moved' || fault.standing === 'Renamed';

/** The fault of the add-on `pin`, read as `read`; none where its place holds the files pinned. */
function faultOf(pin: FactoryAddOn, read: PinRead) {
  const { name, source, version: from } = pin;
  const without = `or go without it with --detach ${name}`;
  if (read.now === null && read.renamed !== undefined) {
    const { name: now, source: at, version: to } = read.renamed;
    return [
      {
        name,
        now,
        source: at,
        standing: 'Renamed',
        from,
        to,
        message: `The add-on ${name} ${from} is called ${now} now, at version ${to}.`,
        way: `Preview the factory's upgrade to take it under its new name.`,
      },
    ] satisfies AddOnFault[] as AddOnFault[];
  }
  if (read.now === null)
    return [
      {
        name,
        source,
        standing: 'Unread',
        from,
        message: `The add-on ${name} ${from} cannot be read at ${source}. ${read.why}`.trim(),
        way: `Put it back there, ${without}.`,
      },
    ] satisfies AddOnFault[] as AddOnFault[];
  const standing = pinStanding(pin, read.now, false);
  if (standing === 'Moved')
    return [
      {
        name,
        source,
        standing,
        from,
        to: read.now.version,
        message: `The add-on ${name} is at version ${read.now.version} at ${source}, and the factory has it at ${from}.`,
        way: `Preview the factory's upgrade to move it.`,
      },
    ] satisfies AddOnFault[] as AddOnFault[];
  if (standing === 'Changed')
    return [
      {
        name,
        source,
        standing,
        from,
        message: `The files of the add-on ${name} at ${source} changed under version ${from}.`,
        way: `Give it a new version for the change, or put its files back, ${without}.`,
      },
    ] satisfies AddOnFault[] as AddOnFault[];
  return [];
}

/**
 * The add-ons of a factory that stop its template being assembled, once each is read; undefined where every one is held.
 * @param reads Each add-on pinned, with what reading it gave, in the factory's order.
 */
export function addOnsUnready(reads: readonly { readonly pin: FactoryAddOn; readonly read: PinRead }[]) {
  const next = addOnsNext(reads.map(({ pin, read }) => pinStanding(pin, read.now, renamedIn(read))));
  if (next === 'Assemble') return undefined;
  const faults: AddOnFault[] = reads.flatMap(({ pin, read }) => faultOf(pin, read));
  return { next, faults: [...faults.filter((one) => !isMoved(one)), ...faults.filter(isMoved)] } satisfies AddOnsUnready;
}

/**
 * The add-ons the `problems` of an assembled template are about, each a fault no move settles, its problems in its words; undefined where
 * they are the template's own.
 * @param pins The add-ons assembled, each as the factory pinned it.
 * @param problems What the assembly refused.
 */
export function addOnsUnfit(pins: readonly FactoryAddOn[], problems: readonly Problem[]) {
  const faults = pins.flatMap(({ name, source, version: from }) => {
    const own = problems.filter((problem) => problem.addOn === name);
    if (!own.length) return [];
    const message = `The add-on ${name} ${from} does not fit: ${own.map((problem) => problem.message).join(' ')}`;
    return [{ name, source, standing: 'Unfit', from, message, way: '' }] satisfies AddOnFault[];
  });
  return faults.length ? ({ next: 'Settle', faults } satisfies AddOnsUnready) : undefined;
}

/**
 * The add-ons to offer a move of: those that moved or were renamed, where moving them is all that is left; else none.
 * @param unready The add-ons that stop the template being assembled; undefined for none.
 */
export const movesOffered = (unready: AddOnsUnready | undefined) => (unready?.next === 'Move' ? unready.faults.filter(isMoved) : []);

/**
 * Moves as a sentence lists them: `<name> <from> → <to>`, the new name before the version where it has one, each after a comma.
 * @param moves The add-ons that moved.
 */
export const movesListed = (moves: readonly MovedAddOn[]) =>
  moves.map((one) => `${one.name} ${one.from} → ${one.standing === 'Renamed' ? `${one.now} ` : ''}${one.to}`).join(', ');

/**
 * The words of `fault` with what to do of one that does not fit: another version, or none of it, detached where `held` has it.
 * @param fault The add-on at fault.
 * @param held The add-ons the factory has.
 */
export const faultWords = (fault: AddOnFault, held: readonly { name: string }[]) =>
  fault.standing === 'Unfit'
    ? `${fault.message} Take a version of ${fault.name} that fits, or ${held.some((one) => one.name === fault.name) ? `go without it with --detach ${fault.name}` : 'leave it out'}.`
    : `${fault.message} ${fault.way}`;

/**
 * What to settle before an upgrade previews: the words of each add-on no move settles, none where moving them is all that is left.
 * @param unready The add-ons that stop the template being assembled; undefined for none.
 * @param held The add-ons the factory has.
 */
export const settleWords = (unready: AddOnsUnready | undefined, held: readonly { name: string }[]) =>
  (unready?.next === 'Settle' ? unready.faults : [])
    .filter((one) => !isMoved(one))
    .map((one) => ` ${faultWords(one, held)}`)
    .join('');
