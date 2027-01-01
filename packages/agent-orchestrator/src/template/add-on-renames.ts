/**
 * What an add-on's version declares it renamed (`spec.upgrade.renames` of its `nemia.yaml`): read off its manifest (`addOnRenamesIn`), and
 * what refuses an entry where the add-on is written (`renameRefusals`), each judged by `addOnRenameRefusal`, `programRenameRefusal` or
 * `settingRenameRefusal`, typed by `contracts/add-on-renames.contract.ts`. How an upgrade follows it is `factory/upgrade/renamed.ts`'s.
 * Pure.
 */
import type {
  AddOnRenameRefusalOf,
  AddOnRenames,
  ProgramRenameRefusalOf,
  RenameRefusal,
  SettingGaveWay,
  SettingHeldValue,
  SettingRenameRefusal,
  SettingRenameRefusalOf,
  VersionRead,
} from '../../contracts/add-on-renames.contract.ts';
import { isMap, type ReadFolder, type Refusal } from './layout.ts';

/** Whether `at` is the first version of a major. */
const opensMajor = (at: VersionRead) => at.major >= 1 && at.minor === 0 && at.patch === 0;

/**
 * What refuses a former name of an add-on, or null where nothing does.
 * @param from The former name.
 * @param at The version of the entry.
 * @param addOn The add-on's name and version.
 * @param earlier The former names declared before it.
 * @public
 */
export const addOnRenameRefusal: AddOnRenameRefusalOf = (from, at, addOn, earlier) => {
  if (!opensMajor(at)) return 'NotMajor';
  if (at.major > addOn.version.major) return 'Ahead';
  if (from === addOn.name) return 'SameName';
  return earlier.includes(from) ? 'Twice' : null;
};

/**
 * What refuses a program's rename, or null where nothing does.
 * @param rename The old name, the new one, and the version of the entry.
 * @param own The add-on's version.
 * @param programs The programs the add-on has.
 * @param earlier The former names declared before it.
 * @public
 */
export const programRenameRefusal: ProgramRenameRefusalOf = (rename, own, programs, earlier) => {
  if (!opensMajor(rename.at)) return 'NotMajor';
  if (rename.at.major > own.major) return 'Ahead';
  if (programs.includes(rename.from)) return 'StillShipped';
  if (!programs.includes(rename.to)) return 'NotShipped';
  return earlier.includes(rename.from) ? 'Twice' : null;
};

/**
 * What refuses a setting said to have given way to another, or null where nothing does.
 * @param rename The old setting, the new one, the value carried and the setting whose value is taken.
 * @param at The version of the entry.
 * @param own The add-on's version.
 * @param declared The settings the add-on declares.
 * @param earlier The settings declared before it to have given way.
 * @public
 */
export const settingRenameRefusal: SettingRenameRefusalOf = (rename, at, own, declared, earlier) => {
  if (!opensMajor(at)) return 'NotMajor';
  if (at.major > own.major) return 'Ahead';
  if (declared.includes(rename.from)) return 'StillDeclared';
  if (!declared.includes(rename.to)) return 'NotDeclared';
  if (rename.valueOf !== null && (rename.valueOf === rename.to || !declared.includes(rename.valueOf))) return 'ValueUnknown';
  return earlier.includes(rename.from) ? 'Twice' : null;
};

/**
 * A version as its three numbers; undefined for a text that is not `x.y.z`.
 * @param text The version, as a manifest writes it.
 */
function versionRead(text: unknown) {
  const [, major, minor, patch] = (typeof text === 'string' ? /^(\d+)\.(\d+)\.(\d+)$/.exec(text) : null) ?? [];
  if (major === undefined) return undefined;
  return { major: Number(major), minor: Number(minor), patch: Number(patch) } satisfies VersionRead;
}

/** Whether a manifest gives a setting this value. */
const isSettingValue = (value: unknown): value is SettingHeldValue => ['string', 'number', 'boolean'].includes(typeof value);

/** A setting that gave way as an entry writes it; none where it names no old one and no new one. */
const settingIn = (entry: { readonly [key in keyof SettingGaveWay]?: unknown }) => {
  const { from, to, whenValue, says } = entry;
  if (typeof from !== 'string' || typeof to !== 'string') return [];
  return [
    {
      from,
      to,
      whenValue: isSettingValue(whenValue) ? whenValue : null,
      valueOf: typeof entry.valueOf === 'string' ? entry.valueOf : null,
      ...(typeof says === 'string' ? { says } : {}),
    } satisfies Omit<SettingGaveWay, 'major'>,
  ];
};

/** The entries of `spec.upgrade.renames` of `folder`, in order: each version as written, the former name, programs and settings. */
function entriesIn(folder: ReadFolder) {
  const manifest = folder.documents.get('nemia.yaml');
  const upgrade = isMap(manifest) && isMap(manifest.spec) && isMap(manifest.spec.upgrade) ? manifest.spec.upgrade : {};
  return (Array.isArray(upgrade.renames) ? upgrade.renames : []).filter(isMap).map((entry) => ({
    version: entry.version,
    addOn: typeof entry.addOn === 'string' ? entry.addOn : undefined,
    programs: Object.entries(isMap(entry.programs) ? entry.programs : {}).flatMap(([from, to]) =>
      typeof to === 'string' ? [{ from, to }] : [],
    ),
    settings: (Array.isArray(entry.settings) ? entry.settings : []).filter(isMap).flatMap(settingIn),
  }));
}

/**
 * What the add-on `folder` declares it renamed, every entry together, each by the major it was made in; an entry whose version is not
 * `x.y.z`, which its check refuses, left out.
 * @param folder The add-on's folder as read.
 */
export function addOnRenamesIn(folder: ReadFolder) {
  const read = entriesIn(folder).flatMap(({ version, addOn, programs, settings }) => {
    const major = versionRead(version)?.major;
    return major === undefined ? [] : [{ major, addOn, programs, settings }];
  });
  return {
    addOns: read.flatMap(({ major, addOn }) => (addOn === undefined ? [] : [{ major, from: addOn }])),
    programs: read.flatMap(({ major, programs }) => programs.map((one) => ({ major, ...one }))),
    settings: read.flatMap(({ major, settings }) => settings.map((one) => ({ major, ...one }) satisfies SettingGaveWay)),
  } satisfies AddOnRenames;
}

/** The words of a refusal of the former name `from`, naming the fix. */
const WORDS = {
  NotMajor: () => 'a rename is made in a new major: write the version it was made in as x.0.0.',
  Ahead: () => "a rename is made no later than the add-on's own version: write the major it was made in, or give the add-on that version.",
  SameName: (from) => `${from} is the name the add-on has: write the name it had before, or remove the entry.`,
  Twice: (from) => `${from} is declared renamed twice: keep one, to the name it has in this version.`,
  StillShipped: (from) => `the add-on still has the program ${from}: remove the program, or the rename.`,
  NotShipped: (from, to) => `${from} is renamed to ${to}, a program the add-on does not have: name one of its programs.`,
} as const satisfies Record<RenameRefusal, (from: string, to: string) => string>;

/** The words of a refusal of the setting `from` said to give way to `to`, which takes the value of `valueOf`, naming the fix. */
const SETTING_WORDS = {
  NotMajor: WORDS.NotMajor,
  Ahead: WORDS.Ahead,
  Twice: (from) => `${from} is declared to give way twice: keep one, to the setting that took its place in this version.`,
  StillDeclared: (from) => `the add-on still declares the setting ${from}: remove the setting, or the rename.`,
  NotDeclared: (from, to) => `${from} gave way to ${to}, a setting the add-on does not declare: name one of its settings.`,
  ValueUnknown: (from, _, valueOf) =>
    `${from} gives the value of ${valueOf}, which is no other setting of the add-on: name one in valueOf.`,
} as const satisfies Record<SettingRenameRefusal, (from: string, to: string, valueOf: string | null) => string>;

/** Each setting of the entry `settings` that is refused, at its place in the list, with the words. */
const settingRefusals = (
  settings: ReturnType<typeof settingIn>,
  at: VersionRead,
  own: VersionRead,
  declared: readonly string[],
  earlier: string[],
) =>
  settings.flatMap((one, i) => {
    const why = settingRenameRefusal({ major: at.major, ...one }, at, own, declared, earlier);
    earlier.push(one.from);
    return why === null ? [] : [{ key: ['settings', i], why, message: SETTING_WORDS[why](one.from, one.to, one.valueOf) }];
  });

/** The names of the settings `folder` declares. */
const settingsIn = (folder: ReadFolder) => {
  const manifest = folder.documents.get('nemia.yaml');
  return isMap(manifest) && isMap(manifest.spec) && isMap(manifest.spec.settings) ? Object.keys(manifest.spec.settings) : [];
};

/**
 * Each problem of what the add-on `folder` declares it renamed, at its key: an entry whose version opens no major or is above the add-on's,
 * one that names no add-on, program or setting, and each name refused. None where the add-on's own version does not read, which is
 * said first.
 * @param folder The add-on's folder as read.
 * @param version The add-on's version.
 */
export function renameRefusals(folder: ReadFolder, version: string) {
  const own = versionRead(version);
  if (own === undefined) return [];
  const programs = folder.files.flatMap((file) => /^programs\/([^/]+)\/program\.yaml$/.exec(file)?.[1] ?? []);
  const declared = settingsIn(folder);
  const earlier = { addOns: [] as string[], programs: [] as string[], settings: [] as string[] };
  return entriesIn(folder).flatMap((entry, i) => {
    const place = ['spec', 'upgrade', 'renames', i];
    const refused = (key: readonly (string | number)[], message: string) => ({ file: 'nemia.yaml', at: [...place, ...key], message });
    const at = versionRead(entry.version);
    if (at === undefined) return [refused(['version'], `version ${String(entry.version)} is not x.y.z: write three numbers.`)];
    if (entry.addOn === undefined && !entry.programs.length && !entry.settings.length)
      return [
        refused(
          [],
          'the entry renames nothing: write addOn, the name the add-on had, programs, each old name with its new one, or settings, each { from, to }.',
        ),
      ];
    const judged = [
      ...(entry.addOn === undefined
        ? []
        : [
            {
              key: ['addOn'],
              from: entry.addOn,
              to: folder.name,
              why: addOnRenameRefusal(entry.addOn, at, { name: folder.name, version: own }, earlier.addOns),
            },
          ]),
      ...entry.programs.map(({ from, to }) => ({
        key: ['programs', from],
        from,
        to,
        why: programRenameRefusal({ from, to, at }, own, programs, earlier.programs),
      })),
    ];
    earlier.addOns.push(...(entry.addOn === undefined ? [] : [entry.addOn]));
    earlier.programs.push(...entry.programs.map(({ from }) => from));
    const named = [
      ...judged.flatMap(({ key, from, to, why }) => (why === null ? [] : [{ key, why, message: WORDS[why](from, to) }])),
      ...settingRefusals(entry.settings, at, own, declared, earlier.settings),
    ];
    const ofVersion = named.find(({ why }) => why === 'NotMajor' || why === 'Ahead');
    if (ofVersion !== undefined) return [refused(['version'], ofVersion.message)];
    return named.map(({ key, message }) => refused(key, message));
  }) satisfies Refusal[];
}
