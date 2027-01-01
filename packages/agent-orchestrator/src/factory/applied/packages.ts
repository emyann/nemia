/**
 * The packages a factory is assembled from, pure: whether two lists of add-ons are the same (`sameAddOns`), how one list moved to another
 * (`addOnMoves`), and the lock file its tree carries (`lockText`), which says exactly what was assembled. A factory with no add-on and a
 * template that is no catalog's carries none, so its tree is the template's render alone.
 */
import type { CatalogTrust } from 'objects';
import { frontmatterValues, withValuesAt } from '../../frontmatter/frontmatter.ts';
import { isMap } from '../../template/index.ts';
import type { FactoryAddOn, PackageFrom } from '../factory.ts';
import { addOnHeld, heldBefore, renamesDue, type AddOnRenamed } from '../upgrade/index.ts';
import { settingFollowed, type Settings } from './settings.ts';

/** The lock file's place in a factory's tree and base. */
export const LOCK_FILE = 'nemia.lock.yaml';

/** A template as the lock file names it: its name, source, version and the digest of its own files, and its pin where a catalog's. */
export type LockedTemplate = { name: string; source: string; version: string; digest: string; from?: PackageFrom };

/**
 * Whether `a` and `b` are the same add-ons, in the same order, each at one version, content and place.
 * @param a One list of add-ons; undefined for none.
 * @param b The other list; undefined for none.
 */
export const sameAddOns = (a: readonly FactoryAddOn[] = [], b: readonly FactoryAddOn[] = []) =>
  a.length === b.length &&
  a.every((one, i) => {
    const other = b[i];
    return (
      other?.name === one.name &&
      other.source === one.source &&
      other.version === one.version &&
      other.digest === one.digest &&
      other.as === one.as &&
      other.from?.commit === one.from?.commit
    );
  });

/**
 * Whether two lists of the names of accepted starts are the same, whatever their order.
 * @param a One list; undefined for none.
 * @param b The other list; undefined for none.
 */
export const sameAccepts = (a: readonly string[] = [], b: readonly string[] = []) =>
  a.length === b.length && [...a].sort().join('\n') === [...b].sort().join('\n');

/**
 * A setting a factory held that gave way to another: the value carried to the new one, absent where that is left as it is held or at its
 * default, and what the add-on says of it, where it says anything.
 */
export type SettingMoved = { from: string; to: string; value?: Settings[string]; says?: string };

/** The settings that gave way, each under the add-on that declares it. */
export type SettingsGaveWay = readonly { readonly addOn: string; readonly setting: SettingMoved }[];

/**
 * An add-on attached (`to` alone), detached (`from` alone) or moved from a version to another, by name, with the name it had where it was
 * renamed (`was`), each of its programs that was, and each setting the factory held that gave way to another; one taken from a catalog with
 * the trust label the person gave that catalog.
 */
export type AddOnMove = {
  name: string;
  was?: string;
  from?: string;
  to?: string;
  programs?: readonly { from: string; to: string }[];
  settings?: readonly SettingMoved[];
  as?: string;
  trust?: CatalogTrust;
  when?: string;
};

/** How a move says an add-on: its version, and its commit where it is a catalog's. */
const saidAt = (one: FactoryAddOn) => (one.from === undefined ? one.version : `${one.version} at ${one.from.commit.slice(0, 7)}`);

/** The move from the add-on `before` to `one`, with the name and the programs `renames` say changed, and its settings of `gaveWay`. */
function moveOf(before: FactoryAddOn, one: FactoryAddOn, renames: readonly AddOnRenamed[], gaveWay: SettingsGaveWay) {
  const programs = renamesDue([addOnHeld(before)], renames).map(({ from, to }) => ({ from, to }));
  const settings = gaveWay.filter(({ addOn }) => addOn === one.name).map(({ setting }) => setting);
  return {
    name: one.name,
    ...(before.name === one.name ? {} : { was: before.name }),
    from: saidAt(before),
    to: saidAt(one),
    ...(programs.length ? { programs } : {}),
    ...(settings.length ? { settings } : {}),
  } satisfies AddOnMove;
}

/**
 * How the add-ons `was` become `now`: each attached, detached, or at another version or place, by name, one from a catalog said at its
 * version and commit, and one renamed said as one move; none where nothing moved.
 * @param was The add-ons the factory has; undefined for none.
 * @param now The add-ons it is to have; undefined for none.
 * @param renames What each of `now` declares it renamed.
 * @param gaveWay The settings the factory held that gave way, as the render followed them.
 */
export function addOnMoves(
  was: readonly FactoryAddOn[] = [],
  now: readonly FactoryAddOn[] = [],
  renames: readonly AddOnRenamed[] = [],
  gaveWay: SettingsGaveWay = [],
) {
  const wanted = new Set(now.map((one) => one.name));
  const left = was.filter((one) => !wanted.has(one.name));
  const beforeOf = (one: FactoryAddOn) => {
    const own = was.find((other) => other.name === one.name);
    const renamed = renames.find((other) => other.name === one.name);
    if (own !== undefined || renamed === undefined) return own;
    const former = heldBefore(left.map(addOnHeld), renamed)?.name;
    return left.find((other) => other.name === former);
  };
  const pairs = now.map((one) => ({ one, before: beforeOf(one) }));
  const moves = pairs.flatMap(({ one, before }) => {
    const named = one.as === undefined ? {} : { as: one.as };
    if (before === undefined) return [{ name: one.name, to: saidAt(one), ...named }] satisfies AddOnMove[];
    if (sameAddOns([before], [one])) return [];
    return [
      {
        ...moveOf(
          before,
          one,
          renames.filter((other) => other.name === one.name),
          gaveWay,
        ),
        ...named,
      },
    ] satisfies AddOnMove[];
  });
  const gone = left.filter((one) => pairs.every(({ before }) => before !== one));
  return [
    ...moves,
    ...gone.map((one) => ({ name: one.name, from: saidAt(one), ...(one.as === undefined ? {} : { as: one.as }) })),
  ] satisfies AddOnMove[] as AddOnMove[];
}

/**
 * The lock file of a factory assembled from `template` and `addOns`.
 * @param template The template, as the lock names it.
 * @param addOns Each add-on, in the order it was assembled.
 */
export const lockText = (template: LockedTemplate, addOns: readonly FactoryAddOn[]) =>
  withValuesAt('', [
    [['apiVersion'], 'nemia.dev/v1alpha1'],
    [['kind'], 'Lock'],
    [['template'], template],
    [
      ['addOns'],
      addOns.map(({ name, source, version, digest, as, from }) => ({
        name,
        source,
        version,
        digest,
        ...(as !== undefined && { as }),
        ...(from !== undefined && { from }),
      })),
    ],
  ]);

/**
 * The digest of the template the lock file `text` names; none where it does not read as one.
 * @param text The lock file's text, as a base holds it; undefined where it holds none.
 */
export function lockedDigestIn(text: string | undefined) {
  if (text === undefined) return undefined;
  const lock = frontmatterValues(text);
  const template = isMap(lock) ? lock.template : undefined;
  const digest = isMap(template) ? template.digest : undefined;
  return typeof digest === 'string' ? digest : undefined;
}

/**
 * The programs renamed since the base `base` was assembled, as the add-ons of the render declare: read off the base's lock file on each
 * pass, so nothing is kept of a rename and one already followed is no longer due. None where the base names no add-on.
 * @param base The files of the base.
 * @param now What each add-on of the render declares it renamed.
 */
export function renamesSince(base: readonly { readonly path: string; readonly bytes: Buffer }[], now: readonly AddOnRenamed[]) {
  const text = now.length ? base.find((entry) => entry.path === LOCK_FILE)?.bytes.toString('utf8') : undefined;
  return text === undefined ? [] : renamesDue(lockedAddOnsIn(text).map(addOnHeld), now);
}

/**
 * The settings a factory holds once each that gave way to another since the add-ons it has is followed (`settingFollowed`): the old one
 * no longer held, and the new one at the value it carries; and those followed, for the plan to say.
 * @param settings The factory's settings.
 * @param was The add-ons the factory has; undefined for none.
 * @param now What each add-on of the render declares it renamed.
 */
export function settingsFollowed(settings: Settings, was: readonly FactoryAddOn[] = [], now: readonly AddOnRenamed[]) {
  const held = new Map(Object.entries(settings));
  const gaveWay: SettingsGaveWay[number][] = [];
  const valueAt = (key: string | null) => (key === null ? null : (held.get(key) ?? null));
  const due = now.flatMap((one) => {
    const before = heldBefore(was.map(addOnHeld), one);
    return before === undefined ? [] : one.renames.settings.map((rename) => ({ addOn: one.name, major: before.major, rename }));
  });
  for (const { addOn, major, rename } of due) {
    const { from, to, says } = rename;
    const { followed, gives } = settingFollowed({ from: valueAt(from), to: valueAt(to), valueOf: valueAt(rename.valueOf) }, major, rename);
    if (!followed) continue;
    held.delete(from);
    if (gives !== null) held.set(to, gives);
    gaveWay.push({
      addOn,
      setting: { from, to, ...(gives === null ? {} : { value: gives }), ...(says === undefined ? {} : { says }) },
    });
  }
  return { settings: Object.fromEntries(held) satisfies Settings, gaveWay };
}

/** The name and version of each add-on the lock file `text` names; none where it does not read as one. */
function lockedAddOnsIn(text: string) {
  const lock = frontmatterValues(text);
  const addOns: unknown = isMap(lock) ? lock.addOns : undefined;
  return (Array.isArray(addOns) ? addOns : []).flatMap((one: unknown) =>
    isMap(one) && typeof one.name === 'string' && typeof one.version === 'string' ? [{ name: one.name, version: one.version }] : [],
  );
}
