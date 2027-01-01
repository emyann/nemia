/**
 * What an add-on's version declares it renamed (`spec.upgrade.renames` of its `nemia.yaml`), and how an upgrade follows it
 * (agent-orchestrator, src/template/add-on-renames.ts and src/factory/upgrade/renamed.ts). A rename is data of the version that has the
 * new names: the major it was made in, what the add-on was called before (`from`), and each program renamed, two old programs becoming
 * one included. `takesOver` says whether an add-on is the one a factory holds under a former name, `addOnPlace` where an add-on attached
 * goes among those the factory has, `programNow` what a program the factory's files name is called now, `bindingBehind` which rename a
 * binding a person wrote in the store does not follow yet, `settingFollowed` what becomes of a setting a factory holds where it gave way to
 * another, and `addOnRenameRefusal`, `programRenameRefusal` and `settingRenameRefusal` what refuses a declaration where the add-on
 * is written.
 *
 * Every rename is declared to the name this version has, so an upgrade that skips versions reads one manifest; a rename is followed only
 * from a version of a lower major than the one it was made in, so a later name that happens to be a former one is left alone. Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** A name the add-on had before the major `major`. */
export type AddOnRename = { readonly major: number; readonly from: string };

/** A program of the add-on called `from` before the major `major`, and `to` in this version. */
export type ProgramRename = { readonly major: number; readonly from: string; readonly to: string };

/** What a version of an add-on declares it renamed, every entry of its `spec.upgrade.renames` together. */
export type AddOnRenames = {
  readonly addOns: readonly AddOnRename[];
  readonly programs: readonly ProgramRename[];
  readonly settings: readonly SettingGaveWay[];
};

/** An add-on a factory holds: its name, and the major of the version pinned. */
export type AddOnHeld = { readonly name: string; readonly major: number };

/** An add-on as a version has it: its name, and the names it had. */
export type AddOnNamed = { readonly name: string; readonly addOns: readonly AddOnRename[] };

/** Whether `now` declares it was called as `held` is, in a major above the one held. */
const follows = (held: AddOnHeld, now: AddOnNamed) =>
  held.name !== now.name && now.addOns.some((one) => one.from === held.name && one.major > held.major);

const takesOverSpec = spec<(held: AddOnHeld, now: AddOnNamed) => boolean>({
  ensures: {
    formerNameTakenOver: {
      description: 'An add-on takes over the one held under a name it declares it had, renamed in a major above the version held',
      condition: ({ input: [held, now], output }) => !follows(held, now) || output,
    },
    neverItself: {
      description: 'An add-on held under the name it has now is moved, never renamed',
      condition: ({ input: [held, now], output }) => held.name !== now.name || !output,
    },
    neverUndeclared: {
      description: 'An add-on takes over no name it does not declare, nor one held at the major of the rename or above',
      condition: ({ input: [held, now], output }) => !output || now.addOns.some((one) => one.from === held.name && one.major > held.major),
    },
  },
});

/** `takesOver`'s type: whether `now` is the add-on held as `held`, renamed since. */
export type TakesOver = Implementation<typeof takesOverSpec>;

/**
 * Where an add-on attached goes among those the factory has: `Last`, after them all; `Own`, in the place of the one of its name;
 * `Renamed`, in the place of the one it was called before, which it replaces; or `Taken`, nowhere: the factory has an add-on under a
 * former name and another that is this one too, so one of them is detached first.
 */
export type AddOnPlace =
  | { readonly kind: 'Last' }
  | { readonly kind: 'Own' }
  | { readonly kind: 'Renamed'; readonly from: string }
  | { readonly kind: 'Taken'; readonly from: string };

/** Whether the factory holds `now` under the name it has now. */
const heldAsNow = (now: AddOnNamed, held: readonly AddOnHeld[]) => held.some((one) => one.name === now.name);

/** Whether no two of `held` have one name. */
const namesOnce = (held: readonly AddOnHeld[]) => held.every((one, i) => held.every((other, j) => i === j || one.name !== other.name));

/** Whether the factory holds `now` twice: under its name and a former one, or under two former ones. */
const heldTwice = (now: AddOnNamed, held: readonly AddOnHeld[]) =>
  held.some((one) => follows(one, now) && (heldAsNow(now, held) || held.some((other) => other.name !== one.name && follows(other, now))));

const addOnPlaceSpec = spec<(now: AddOnNamed, held: readonly AddOnHeld[]) => AddOnPlace>({
  /** Which of the add-ons held under former names a refusal names, where there are several, is the code's choice. */
  open: ['output.from'],
  requires: ({ input: [, held] }) => namesOnce(held),
  ensures: {
    renamedInPlace: {
      description: 'An add-on held under one former name alone is replaced where it stands',
      condition: ({ input: [now, held], output }) =>
        heldTwice(now, held) || !held.some((one) => follows(one, now)) || output.kind === 'Renamed',
    },
    fromIsHeld: {
      description: 'The former name said is one the factory holds the add-on under',
      condition: ({ input: [now, held], output }) =>
        (output.kind !== 'Renamed' && output.kind !== 'Taken') || held.some((one) => one.name === output.from && follows(one, now)),
    },
    twiceIsTaken: {
      description: 'An add-on the factory already holds under its new name, or under two former ones, takes over neither',
      condition: ({ input: [now, held], output }) => heldTwice(now, held) === (output.kind === 'Taken'),
    },
    ownInPlace: {
      description: 'An add-on held under its own name alone keeps its place',
      condition: ({ input: [now, held], output }) =>
        held.some((one) => follows(one, now)) || heldAsNow(now, held) === (output.kind === 'Own'),
    },
  },
});

/** `addOnPlace`'s type: where the add-on `now` goes among `held`. */
export type AddOnPlaceOf = Implementation<typeof addOnPlaceSpec>;

/** Whether `one` renamed `program` since the major `heldMajor`. */
const renamedSince = (one: ProgramRename, program: string, heldMajor: number) => one.from === program && one.major > heldMajor;

/** Whether no program is renamed twice. */
const programsOnce = (programs: readonly ProgramRename[]) =>
  programs.every((one, i) => programs.every((other, j) => i === j || one.from !== other.from));

const programNowSpec = spec<(program: string, heldMajor: number, programs: readonly ProgramRename[]) => string>({
  requires: ({ input: [, , programs] }) => programsOnce(programs),
  ensures: {
    renamedFollowed: {
      description: 'A program renamed in a major above the one held is called by its new name',
      condition: ({ input: [program, heldMajor, programs], output }) =>
        programs.every((one) => !renamedSince(one, program, heldMajor) || output === one.to),
    },
    othersKept: {
      description: 'A program no rename since the version held names keeps its name',
      condition: ({ input: [program, heldMajor, programs], output }) =>
        programs.some((one) => renamedSince(one, program, heldMajor)) || output === program,
    },
  },
});

/** `programNow`'s type: what the program `program` of an add-on held at `heldMajor` is called now. */
export type ProgramNow = Implementation<typeof programNowSpec>;

/** Whether a binding of `named` programs names what `one` renamed and not what it is called now. */
const behind = (named: readonly string[], one: ProgramRename) => named.includes(one.from) && !named.includes(one.to);

const bindingBehindSpec = spec<(named: readonly string[], due: readonly ProgramRename[]) => ProgramRename | null>({
  /** Which rename is said, where a binding is behind several, is the code's choice. */
  open: ['output.from', 'output.to', 'output.major'],
  ensures: {
    behindSaid: {
      description: 'A binding that names a renamed program and not its new name is behind',
      condition: ({ input: [named, due], output }) => !due.some((one) => behind(named, one)) || output !== null,
    },
    onlyBehindSaid: {
      description: 'The rename said is one of those due, which the binding does not follow; one that names both names is not behind',
      condition: ({ input: [named, due], output }) =>
        output === null || (behind(named, output) && due.some((one) => one.from === output.from && one.to === output.to)),
    },
  },
});

/** `bindingBehind`'s type: the rename of `due` that a binding naming the programs `named` does not follow, or null. */
export type BindingBehind = Implementation<typeof bindingBehindSpec>;

/** A version as a manifest writes it, `x.y.z`. */
export type VersionRead = { readonly major: number; readonly minor: number; readonly patch: number };

/** Whether `at` is the first version of a major, which a rename is made in. */
const opensMajor = (at: VersionRead) => at.major >= 1 && at.minor === 0 && at.patch === 0;

/**
 * Why an entry is refused where the add-on is written: its version opens no major (`NotMajor`) or is above the add-on's own (`Ahead`);
 * the add-on's former name is the one it has (`SameName`); a former name is declared twice (`Twice`); the add-on still has the old program
 * (`StillShipped`), or the new one is not (`NotShipped`).
 */
export type RenameRefusal = 'NotMajor' | 'Ahead' | 'SameName' | 'Twice' | 'StillShipped' | 'NotShipped';

/** Whether the version of an entry can hold a rename of an add-on at `own`. */
const versionStands = (at: VersionRead, own: VersionRead) => opensMajor(at) && !(at.major > own.major);

const addOnRenameRefusalSpec = spec<
  (
    from: string,
    at: VersionRead,
    addOn: { readonly name: string; readonly version: VersionRead },
    earlier: readonly string[],
  ) => Extract<RenameRefusal, 'NotMajor' | 'Ahead' | 'SameName' | 'Twice'> | null
>({
  ensures: {
    onlyAtAMajor: {
      description: 'A rename said to be made in a version that opens no major is refused as that',
      condition: ({ input: [, at], output }) => opensMajor(at) === (output !== 'NotMajor'),
    },
    neverAhead: {
      description: "A rename said to be made in a major above the add-on's own version is refused as ahead of it",
      condition: ({ input: [, at, addOn], output }) => (opensMajor(at) && at.major > addOn.version.major) === (output === 'Ahead'),
    },
    neverItsOwnName: {
      description: 'An add-on is not declared renamed from the name it has',
      condition: ({ input: [from, at, addOn], output }) =>
        (versionStands(at, addOn.version) && from === addOn.name) === (output === 'SameName'),
    },
    formerNameOnce: {
      description: 'A former name is declared once',
      condition: ({ input: [from, at, addOn, earlier], output }) =>
        (versionStands(at, addOn.version) && from !== addOn.name && earlier.includes(from)) === (output === 'Twice'),
    },
  },
});

/** `addOnRenameRefusal`'s type: what refuses the former name `from` of `addOn`, `earlier` those declared before it. */
export type AddOnRenameRefusalOf = Implementation<typeof addOnRenameRefusalSpec>;

const programRenameRefusalSpec = spec<
  (
    rename: { readonly from: string; readonly to: string; readonly at: VersionRead },
    own: VersionRead,
    programs: readonly string[],
    earlier: readonly string[],
  ) => Extract<RenameRefusal, 'NotMajor' | 'Ahead' | 'Twice' | 'StillShipped' | 'NotShipped'> | null
>({
  ensures: {
    onlyAtAMajor: {
      description: 'A program said to be renamed in a version that opens no major is refused as that',
      condition: ({ input: [rename], output }) => opensMajor(rename.at) === (output !== 'NotMajor'),
    },
    neverAhead: {
      description: "A program said to be renamed in a major above the add-on's own version is refused as ahead of it",
      condition: ({ input: [rename, own], output }) => (opensMajor(rename.at) && rename.at.major > own.major) === (output === 'Ahead'),
    },
    oldNameGone: {
      description: 'A program the add-on still has is not renamed, so a former name never means two programs',
      condition: ({ input: [rename, own, programs], output }) =>
        (versionStands(rename.at, own) && programs.includes(rename.from)) === (output === 'StillShipped'),
    },
    newNameShipped: {
      description: 'A program is renamed to one this version has, so a reference is never rewritten to nothing',
      condition: ({ input: [rename, own, programs], output }) =>
        (versionStands(rename.at, own) && !programs.includes(rename.from) && !programs.includes(rename.to)) === (output === 'NotShipped'),
    },
    formerNameOnce: {
      description: 'A program has one new name; two programs may take the same one',
      condition: ({ input: [rename, own, programs, earlier], output }) =>
        (versionStands(rename.at, own) &&
          !programs.includes(rename.from) &&
          programs.includes(rename.to) &&
          earlier.includes(rename.from)) ===
        (output === 'Twice'),
    },
  },
});

/**
 * `programRenameRefusal`'s type: what refuses `rename`, `own` the add-on's version, `programs` its programs and `earlier` the former names
 * declared before it.
 */
export type ProgramRenameRefusalOf = Implementation<typeof programRenameRefusalSpec>;

/** A setting's value as a factory holds it. */
export type SettingHeldValue = string | number | boolean;

/**
 * A setting of the add-on called `from` before the major `major`, which gave way to `to`. With `whenValue` null and `valueOf` null it is a
 * plain rename, the value carried. `whenValue` is the one value that is carried on, any other leaving `to` at its default; `valueOf` names
 * the setting whose value `to` takes, where the old one said yes or no to what another setting says.
 */
export type SettingRename = {
  readonly major: number;
  readonly from: string;
  readonly to: string;
  readonly whenValue: SettingHeldValue | null;
  readonly valueOf: string | null;
};

/** A setting that gave way as a manifest declares it, with what an upgrade's plan says of it, where it says anything. */
export type SettingGaveWay = SettingRename & { readonly says?: string };

/** What a factory holds of the settings a rename names, each null where it holds none: the old, the new, and the one `valueOf` names. */
export type RenameHeld = {
  readonly from: SettingHeldValue | null;
  readonly to: SettingHeldValue | null;
  readonly valueOf: SettingHeldValue | null;
};

/**
 * What an upgrade does of a setting that gave way: `followed`, the old one is no longer held; `gives`, the value the new one is then
 * held at, null where nothing is written to it: it stays as the factory holds it, or at its default.
 */
export type SettingFollowed = { readonly followed: boolean; readonly gives: SettingHeldValue | null };

/** A number a person can write: a manifest and a flag hold no other. */
const isWritten = (value: SettingHeldValue | null) => typeof value !== 'number' || !Number.isNaN(value);

/** Whether the value held under the old name is one that is carried on. */
const isCarried = (held: RenameHeld, rename: SettingRename) => rename.whenValue === null || held.from === rename.whenValue;

const settingFollowedSpec = spec<(held: RenameHeld, heldMajor: number, rename: SettingRename) => SettingFollowed>({
  requires: ({ input: [held] }) => isWritten(held.from) && isWritten(held.to) && isWritten(held.valueOf),
  ensures: {
    followedOnceFromAnEarlierMajor: {
      description: 'A rename is followed exactly where the factory holds the old setting and comes from a major before the rename',
      condition: ({ input: [held, heldMajor, rename], output }) => output.followed === (held.from !== null && rename.major > heldMajor),
    },
    neverOverWhatIsHeld: {
      description: 'Nothing is written to the new setting where the rename is not followed, or where the factory already holds it',
      condition: ({ input: [held], output }) => output.gives === null || (output.followed && held.to === null),
    },
    anotherValueIsNotCarried: {
      description: 'Where one value alone is carried on and the factory held another, the new setting is left at its default',
      condition: ({ input: [held, , rename], output }) => isCarried(held, rename) || output.gives === null,
    },
    theValueDeclaredIsGiven: {
      description: 'Else the new setting takes the value declared: the old one its own, or that of the setting named, where it is held',
      condition: ({ input: [held, , rename], output }) =>
        !output.followed ||
        held.to !== null ||
        !isCarried(held, rename) ||
        output.gives === (rename.valueOf === null ? held.from : held.valueOf),
    },
  },
});

/** `settingFollowed`'s type: what an upgrade from the major `heldMajor` of an add-on does of a setting that gave way to another. */
export type SettingFollowedOf = Implementation<typeof settingFollowedSpec>;

/**
 * Why a setting's entry is refused: as a rename is (`NotMajor`, `Ahead`, `Twice`); the add-on still declares the old setting
 * (`StillDeclared`); or it does not declare the new one (`NotDeclared`), or the one whose value it takes, or that is the new one itself
 * (`ValueUnknown`).
 */
export type SettingRenameRefusal = 'NotMajor' | 'Ahead' | 'StillDeclared' | 'NotDeclared' | 'ValueUnknown' | 'Twice';

/** Whether the setting whose value the new one takes is another the add-on declares, or none is named. */
const valueKnown = (rename: SettingRename, declared: readonly string[]) =>
  rename.valueOf === null || (rename.valueOf !== rename.to && declared.includes(rename.valueOf));

const settingRenameRefusalSpec = spec<
  (
    rename: SettingRename,
    at: VersionRead,
    own: VersionRead,
    declared: readonly string[],
    earlier: readonly string[],
  ) => SettingRenameRefusal | null
>({
  ensures: {
    onlyAtAMajor: {
      description: 'A setting said to give way in a version that opens no major is refused as that',
      condition: ({ input: [, at], output }) => opensMajor(at) === (output !== 'NotMajor'),
    },
    neverAhead: {
      description: "A setting said to give way in a major above the add-on's own version is refused as ahead of it",
      condition: ({ input: [, at, own], output }) => (opensMajor(at) && at.major > own.major) === (output === 'Ahead'),
    },
    oldOneGone: {
      description: 'A setting the add-on still declares did not give way',
      condition: ({ input: [rename, at, own, declared], output }) =>
        (versionStands(at, own) && declared.includes(rename.from)) === (output === 'StillDeclared'),
    },
    newOneDeclared: {
      description: 'A setting gives way to one this version declares, so a value is never carried to nothing',
      condition: ({ input: [rename, at, own, declared], output }) =>
        (versionStands(at, own) && !declared.includes(rename.from) && !declared.includes(rename.to)) === (output === 'NotDeclared'),
    },
    valueDeclared: {
      description: 'The setting whose value is taken is another one this version declares',
      condition: ({ input: [rename, at, own, declared], output }) =>
        (versionStands(at, own) && !declared.includes(rename.from) && declared.includes(rename.to) && !valueKnown(rename, declared)) ===
        (output === 'ValueUnknown'),
    },
    formerNameOnce: {
      description: 'A setting gives way to one other',
      condition: ({ input: [rename, at, own, declared, earlier], output }) =>
        (versionStands(at, own) &&
          !declared.includes(rename.from) &&
          declared.includes(rename.to) &&
          valueKnown(rename, declared) &&
          earlier.includes(rename.from)) ===
        (output === 'Twice'),
    },
  },
});

/**
 * `settingRenameRefusal`'s type: what refuses `rename`, made in the version `at`, `own` the add-on's version, `declared` the settings it
 * declares and `earlier` the settings declared before it to have given way.
 */
export type SettingRenameRefusalOf = Implementation<typeof settingRenameRefusalSpec>;
