/**
 * What an add-on's version declares it renamed (`spec.upgrade.renames` of its `nemia.yaml`): read off its manifest (`addOnRenamesIn`), and
 * what refuses an entry where the add-on is written (`renameRefusals`), each judged by `addOnRenameRefusal` or `programRenameRefusal`,
 * typed by `contracts/add-on-renames.contract.ts`. How an upgrade follows it is `factory/upgrade/renamed.ts`'s. Pure.
 */
import type {
  AddOnRenameRefusalOf,
  AddOnRenames,
  ProgramRenameRefusalOf,
  RenameRefusal,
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
 * A version as its three numbers; undefined for a text that is not `x.y.z`.
 * @param text The version, as a manifest writes it.
 */
function versionRead(text: unknown) {
  const [, major, minor, patch] = (typeof text === 'string' ? /^(\d+)\.(\d+)\.(\d+)$/.exec(text) : null) ?? [];
  if (major === undefined) return undefined;
  return { major: Number(major), minor: Number(minor), patch: Number(patch) } satisfies VersionRead;
}

/** The entries of `spec.upgrade.renames` of `folder`, in order: each version as written, the add-on's former name, and its programs. */
function entriesIn(folder: ReadFolder) {
  const manifest = folder.documents.get('nemia.yaml');
  const upgrade = isMap(manifest) && isMap(manifest.spec) && isMap(manifest.spec.upgrade) ? manifest.spec.upgrade : {};
  return (Array.isArray(upgrade.renames) ? upgrade.renames : []).filter(isMap).map((entry) => ({
    version: entry.version,
    addOn: typeof entry.addOn === 'string' ? entry.addOn : undefined,
    programs: Object.entries(isMap(entry.programs) ? entry.programs : {}).flatMap(([from, to]) =>
      typeof to === 'string' ? [{ from, to }] : [],
    ),
  }));
}

/**
 * What the add-on `folder` declares it renamed, every entry together, each by the major it was made in; an entry whose version is not
 * `x.y.z`, which its check refuses, left out.
 * @param folder The add-on's folder as read.
 */
export function addOnRenamesIn(folder: ReadFolder) {
  const read = entriesIn(folder).flatMap(({ version, addOn, programs }) => {
    const major = versionRead(version)?.major;
    return major === undefined ? [] : [{ major, addOn, programs }];
  });
  return {
    addOns: read.flatMap(({ major, addOn }) => (addOn === undefined ? [] : [{ major, from: addOn }])),
    programs: read.flatMap(({ major, programs }) => programs.map((one) => ({ major, ...one }))),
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

/**
 * Each problem of what the add-on `folder` declares it renamed, at its key: an entry whose version opens no major or is above the add-on's,
 * one that names neither an add-on nor a program, and each name refused. None where the add-on's own version does not read, which is
 * said first.
 * @param folder The add-on's folder as read.
 * @param version The add-on's version.
 */
export function renameRefusals(folder: ReadFolder, version: string) {
  const own = versionRead(version);
  if (own === undefined) return [];
  const programs = folder.files.flatMap((file) => /^programs\/([^/]+)\/program\.yaml$/.exec(file)?.[1] ?? []);
  const earlier = { addOns: [] as string[], programs: [] as string[] };
  return entriesIn(folder).flatMap((entry, i) => {
    const place = ['spec', 'upgrade', 'renames', i];
    const refused = (key: readonly string[], message: string) => ({ file: 'nemia.yaml', at: [...place, ...key], message });
    const at = versionRead(entry.version);
    if (at === undefined) return [refused(['version'], `version ${String(entry.version)} is not x.y.z: write three numbers.`)];
    if (entry.addOn === undefined && !entry.programs.length)
      return [refused([], 'the entry renames nothing: write addOn, the name the add-on had, or programs, each old name with its new one.')];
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
    const ofVersion = judged.find(({ why }) => why === 'NotMajor' || why === 'Ahead');
    if (ofVersion?.why) return [refused(['version'], WORDS[ofVersion.why](ofVersion.from, ofVersion.to))];
    return judged.flatMap(({ key, from, to, why }) => (why === null ? [] : [refused(key, WORDS[why](from, to))]));
  }) satisfies Refusal[];
}
