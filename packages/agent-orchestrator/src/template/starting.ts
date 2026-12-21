/**
 * The add-ons a template lists as its factory's start (`spec.addOns`), read off its manifest (`startingAddOnsIn`) and judged by
 * themselves: whether each is attached on an origin (`startingHolds`), which origins are worth judging (`startingOrigins`), and what
 * refuses an entry against the add-on Nemia ships under its name (`startingRefusal`), typed by `contracts/starting-add-on.contract.ts`.
 * What the add-ons break once assembled with the template is `assembledTree`'s (`starting.verb.ts`).
 */
import type {
  ShippedAddOn,
  StartingAddOn,
  StartingHolds,
  StartingOrigins,
  StartingRefusal,
  StartingRefusalOf,
  StartingValue,
} from '../../contracts/starting-add-on.contract.ts';
import type { ReadFolder } from './index.ts';
import { isMap } from './index.ts';

export type { ShippedAddOn, StartingAddOn, StartingOrigin, StartingRefusal } from '../../contracts/starting-add-on.contract.ts';

/**
 * Whether `listed` is attached to a factory made on `origin`.
 * @param listed The entry, with the condition it is attached under.
 * @param origin The host the factory's first writable volume was cloned from, where it was.
 */
export const startingHolds: StartingHolds = (listed, origin) =>
  (listed.whenOrigin === undefined || origin.originHost === listed.whenOrigin) &&
  (listed.unlessOrigin === undefined || origin.originHost !== listed.unlessOrigin);

/**
 * The origins the entries are judged on: the one with no host, and one for each host a condition names.
 * @param listed The entries of a template's `spec.addOns`.
 */
export const startingOrigins: StartingOrigins = (listed) => [
  {},
  ...listed.flatMap((one) => {
    const originHost = one.whenOrigin ?? one.unlessOrigin;
    return originHost === undefined ? [] : [{ originHost }];
  }),
];

/** The type a value reads as. */
const typeOf = (value: StartingValue) => (typeof value === 'string' ? 'string' : typeof value === 'number' ? 'number' : 'boolean');

/**
 * What refuses `listed`, or null where nothing does.
 * @param listed The entry.
 * @param earlier The names listed before it that hold on the same origin.
 * @param shipped The add-on Nemia ships under its name and the settings it declares; none where it ships none.
 */
export const startingRefusal: StartingRefusalOf = (listed, earlier, shipped) => {
  if (shipped === undefined) return { reason: 'NotShipped' };
  if (earlier.includes(listed.name)) return { reason: 'ListedTwice' };
  for (const given of listed.settings) {
    if (shipped.settings.some((one) => one.key === given.key && one.type === typeOf(given.value))) continue;
    const declared = shipped.settings.some((one) => one.key === given.key);
    return declared ? { reason: 'SettingMistyped', setting: given.key } : { reason: 'SettingNotDeclared', setting: given.key };
  }
  return null;
};

/**
 * The words of a refusal, naming the fix.
 * @param refusal What refused the entry.
 * @param listed The entry.
 * @param shipped The add-ons Nemia ships, by name, each with the settings it declares; none read for a name that is none.
 */
export function startingLine(refusal: StartingRefusal, listed: StartingAddOn, shipped: readonly ShippedAddOn[]) {
  const names = shipped.map((one) => one.name).join(', ') || 'none';
  const declared =
    shipped
      .find((one) => one.name === listed.name)
      ?.settings.map((one) => `${one.key} (${one.type})`)
      .join(', ') || 'none';
  switch (refusal.reason) {
    case 'NotShipped':
      return `${listed.name} is no add-on Nemia ships: name one of ${names}.`;
    case 'ListedTwice':
      return `${listed.name} is listed twice where both are attached: list it once, or give the two entries conditions that exclude each other.`;
    case 'SettingNotDeclared':
      return `${listed.name} declares no setting ${refusal.setting}: give one of ${declared}, or remove it.`;
    case 'SettingMistyped':
      return `${listed.name} declares ${refusal.setting} of another type than the value given: it declares ${declared}.`;
  }
}

/** A scalar a manifest's setting holds, or none. */
const valueOf = (value: unknown) =>
  typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' ? value : undefined;

/**
 * The entries of `spec.addOns` of the template `folder` holds, in order, each its name, its settings in the order written and the
 * conditions as written; none where it lists none. An item that is no entry, which the template's check refuses, is left out.
 * @param folder The template's documents, read.
 */
export function startingAddOnsIn(folder: ReadFolder) {
  const manifest = folder.documents.get('nemia.yaml');
  const listed = isMap(manifest) && isMap(manifest.spec) && Array.isArray(manifest.spec.addOns) ? manifest.spec.addOns : [];
  return listed.flatMap((entry, at) => {
    if (!isMap(entry) || typeof entry.name !== 'string') return [];
    const settings = isMap(entry.settings)
      ? Object.entries(entry.settings).flatMap(([key, value]) => {
          const read = valueOf(value);
          return read === undefined ? [] : [{ key, value: read }];
        })
      : [];
    return [
      {
        at,
        entry: {
          name: entry.name,
          settings,
          ...(typeof entry.whenOrigin === 'string' && { whenOrigin: entry.whenOrigin }),
          ...(typeof entry.unlessOrigin === 'string' && { unlessOrigin: entry.unlessOrigin }),
        } satisfies StartingAddOn,
      },
    ];
  });
}
