/**
 * The ways out of a refused upgrade of a factory, and of a refused choice for one of its conflicts, as the refusal carries them
 * (`details.remedies`): one builder for each thing that refuses, given what it refused. An upgrade is made again as its preview, whatever
 * was refused, so no way out files one; everything else the person asked stays with whoever made the call. A choice refused (`factory
 * resolve`) is about an upgrade under way, so its ways out that change the upgrade are commands of their own. Pure, as `fixes.ts`.
 */
import { type Act, DRY_RUN_ALL, type RefusalFix } from 'objects';
import { again, editFactory, oneOf, type RefusedCall, served } from './fixes.ts';

/**
 * What refused an upgrade, a choice, a make or a takeover is told: the factory, and the call to make again (`upgradeCall`, `resolveCall`,
 * and `addCall` and `adoptCall` of `make-fixes.ts`).
 */
export type UpgradeAsked = { readonly factory: string; readonly call: RefusedCall };

/** The words of a command, as its verb reads them. */
type Words = Readonly<Record<string, unknown>>;

/** The command an upgrade is. */
const UPGRADE = 'factory upgrade';

/** The command a choice for a conflict is. */
const RESOLVE = 'factory resolve';

/** The arguments that name the factory and ask the preview. */
const previewOf = (factory: string) => ({ factory: { value: factory }, dryRun: { value: DRY_RUN_ALL } }) satisfies Act['args'];

/** The text of `args` under `key`, as an argument; none where it gives none. */
const textGiven = (args: Words, key: string) => {
  const value = args[key];
  return typeof value === 'string' ? { [key]: { value } } : {};
};

/**
 * The call that previews the upgrade `args` ask.
 * @param factory The factory's name.
 * @param args The words the upgrade was asked with.
 */
export const upgradeCall = (factory: string, args: Words) =>
  ({ command: UPGRADE, args: { ...previewOf(factory), ...textGiven(args, 'to') } }) satisfies RefusedCall;

/** The side `args` choose: the factory's, the template's, both, or a file's text, open where only its text was sent. */
const sideOf = (args: Words) => {
  const side: Act['args'] =
    args.ours === true
      ? { ours: { value: true } }
      : args.theirs === true
        ? { theirs: { value: true } }
        : args.both === true
          ? { both: { value: true } }
          : { file: typeof args.file === 'string' ? { value: args.file } : { open: 'file' } };
  return side;
};

/**
 * The call that makes the choice `args` ask for one conflict.
 * @param factory The factory's name.
 * @param args The words the choice was asked with.
 */
export const resolveCall = (factory: string, args: Words) =>
  ({
    command: RESOLVE,
    args: { factory: { value: factory }, ...textGiven(args, 'conflict'), ...sideOf(args) },
  }) satisfies RefusedCall;

/** A remedy's name cut to what one takes. */
const named = (text: string) => text.slice(0, 60).trim();

/** The refused call made again with `args` changed, or, where a choice was refused, the upgrade previewed by a command of its own. */
const previewWith = ({ factory, call }: UpgradeAsked, args: Act['args'], was?: Readonly<Record<string, string>>) =>
  call.command === RESOLVE ? { acts: [{ command: UPGRADE, args: { ...previewOf(factory), ...args } }] } : again(call, args, was);

/**
 * Add-ons that only have to move too: the upgrade previewed with each, a block taken alone under its own argument.
 * @param asked The factory and the call refused.
 * @param moves The add-ons to move, each by the source it was taken from, and whether that is a block taken alone.
 */
export const moveFixes = (asked: UpgradeAsked, moves: readonly { readonly source: string; readonly block: boolean }[]) => {
  const sources = (block: boolean) => moves.filter((one) => one.block === block).map((one) => one.source);
  const under = (key: string, value: string[]) => (value.length === 0 ? {} : { [key]: { value } });
  return served(
    [
      {
        name: moves.length === 1 ? 'Move the add-on too' : 'Move the add-ons too',
        ...previewWith(asked, { ...under('addOns', sources(false)), ...under('blocks', sources(true)) }),
      },
    ],
    asked.factory,
  );
};

/** An add-on no move settles, and whether the upgrade can go without it by detaching it. */
export type StuckAddOn = {
  readonly name: string;
  readonly source: string;
  readonly from: string;
  readonly standing: 'Unread' | 'Changed' | 'Unfit';
  readonly detaches: boolean;
};

/** What keeps an add-on no move settles, in words, since it is done where the add-on is kept. */
const keeping = ({ name, source, from, standing }: StuckAddOn) => {
  const ways = {
    Unread: { name: named(`Put ${name} back`), hint: `Put the add-on ${name} ${from} back at ${source}, then try again.` },
    Changed: {
      name: named(`Give ${name} a new version`),
      hint: `Give the add-on ${name} a new version for the change, or put its files back, then try again.`,
    },
    Unfit: { name: named(`Take another version of ${name}`), hint: `Take a version of the add-on ${name} that fits, then try again.` },
  } satisfies Record<StuckAddOn['standing'], RefusalFix>;
  return ways[standing];
};

/** The upgrade without the add-on `name`. */
const without = (asked: UpgradeAsked, name: string) =>
  ({ name: named(`Go without ${name}`), ...previewWith(asked, { detach: { value: [name] } }) }) satisfies RefusalFix;

/**
 * Add-ons no move settles: for each, what keeps it, then the upgrade without it, in words where the call itself attaches it, since a
 * detach comes before what is attached.
 * @param asked The factory and the call refused.
 * @param faults The add-ons.
 */
export const stuckFixes = (asked: UpgradeAsked, faults: readonly StuckAddOn[]) =>
  served(
    faults.flatMap((one) => [
      keeping(one),
      one.detaches ? without(asked, one.name) : { name: named(`Leave ${one.name} out`), hint: `Ask again without the add-on ${one.name}.` },
    ]),
    asked.factory,
  );

/**
 * Add-ons a version's declaration attaches, whose template then does not render: the upgrade without each.
 * @param asked The factory and the call refused.
 * @param picks The names of the add-ons declared.
 */
export const pickedFixes = (asked: UpgradeAsked, picks: readonly string[]) =>
  served(
    picks.map((name) => without(asked, name)),
    asked.factory,
  );

/** A setting refused, as far as its way out goes: its key, why, its type where it is declared, and the word that gave it, where one did. */
export type SettingToFix = {
  readonly key: string;
  readonly why: 'Unset' | 'Mistyped' | 'Unlisted' | 'Undeclared' | 'Malformed';
  readonly type?: 'string' | 'number' | 'boolean';
  readonly values?: readonly string[];
  readonly word?: string;
  readonly declared?: readonly string[];
};

/** The way out of one setting refused: its values to choose from, a field for its value, or words where its key is what is wrong. */
const settingFix = (asked: UpgradeAsked, sets: readonly string[], { key, why, type, values, word, declared = [] }: SettingToFix) => {
  if (why === 'Malformed') return { name: 'Name the setting', hint: 'Give a setting as its name, =, then its value: region=eu.' };
  if (why === 'Undeclared')
    return {
      name: named(`Leave ${key} out`),
      hint:
        declared.length === 0
          ? `Ask again without ${key}.`
          : `Ask again without ${key}, or name one of ${declared.join(', ')} in its place.`,
    };
  const choice = values ?? (type === 'boolean' ? ['true', 'false'] : undefined);
  const given =
    choice !== undefined ? { choice: [...choice], before: `${key}=` } : { open: type === 'number' ? 'number' : 'value', before: `${key}=` };
  const was = word !== undefined && sets.includes(word) ? { sets: word } : undefined;
  return { name: named(`Set ${key}`), ...previewWith(asked, { sets: given }, was) };
};

/**
 * Settings the template refuses: each given, one it cannot read replaced where it was typed.
 * @param asked The factory and the call refused.
 * @param sets The settings' words typed, each `<key>=<value>`.
 * @param settings The settings refused.
 */
export const settingFixes = (asked: UpgradeAsked, sets: readonly string[], settings: readonly SettingToFix[]) =>
  served(
    settings.map((one) => settingFix(asked, sets, one)),
    asked.factory,
  );

/**
 * A factory made from no template: its first add-on, or a template it is taken over by, each a command of its own, since a version asked
 * of it has none to go to.
 * @param factory The factory's name.
 */
export const untemplatedFixes = (factory: string) =>
  served(
    [
      { name: 'Add an add-on', acts: [{ command: UPGRADE, args: { ...previewOf(factory), addOns: { open: 'add-on' } } }] },
      {
        name: 'Put it on a template',
        acts: [{ command: 'factory adopt', args: { ...previewOf(factory), template: { open: 'template' } } }],
      },
    ],
    factory,
  );

/**
 * A factory the daemon has still to render, or whose base it has still to name: words, since a pass of the daemon does it.
 * @param back Where the template is to be put back first, for a pass to read it; undefined where it is there.
 */
export const passFixes = (back?: string) =>
  served([
    {
      name: back === undefined ? 'Start the daemon' : 'Put the template back',
      hint: `${back === undefined ? 'Start' : `Put the template back at ${back}, start`} the daemon, and try again once the factory shows as applied.`,
    },
  ]);

/**
 * A template at another version than the one asked: its catalog read again, or another template named.
 * @param asked The factory and the call refused.
 * @param to The version asked.
 * @param catalog The catalog the template is taken from; undefined for none.
 */
export const otherVersionFixes = (asked: UpgradeAsked, to: string, catalog?: string) =>
  served(
    [
      ...(catalog === undefined ? [] : [catalogRead(asked.call, catalog)]),
      { name: 'Name another template', ...previewWith(asked, { to: { value: to }, template: { open: 'template' } }) },
    ],
    asked.factory,
  );

/**
 * An upgrade that names no version: one given.
 * @param asked The factory and the call refused.
 */
export const versionFixes = (asked: UpgradeAsked) =>
  served([{ name: 'Name the version', ...previewWith(asked, { to: { open: 'x.y.z' } }) }], asked.factory);

/**
 * A version below the one applied: the upgrade saying so.
 * @param asked The factory and the call refused.
 */
export const downgradeFixes = (asked: UpgradeAsked) =>
  served([{ name: 'Downgrade it', ...previewWith(asked, { downgrade: { value: true } }) }], asked.factory);

/**
 * A template changed under the version applied: words, since the version is the template's own.
 */
export const sameVersionFixes = () =>
  served([{ name: 'Give the template a new version', hint: 'Give the template a new version for the change, then upgrade to it.' }]);

/**
 * A call that needs its plan, made with none or with another than the one it is now: its preview, which gives the plan.
 * @param asked The factory and the call refused.
 */
export const previewFixes = (asked: UpgradeAsked) =>
  served([{ name: 'Preview it', ...previewWith(asked, { dryRun: { value: DRY_RUN_ALL } }) }], asked.factory);

/**
 * A choice for a conflict of an upgrade nobody filed: that upgrade's preview, which gives the line a person files it with.
 * @param asked The factory and the choice refused.
 * @param to The version to preview; undefined where the person says which.
 */
export const unfiledFixes = (asked: UpgradeAsked, to?: string) =>
  served(
    [{ name: 'Preview the upgrade', ...previewWith(asked, { to: to === undefined ? { open: 'x.y.z' } : { value: to } }) }],
    asked.factory,
  );

/**
 * A choice for no conflict of the upgrade: one of its conflicts in its place, none where it has none.
 * @param asked The factory and the choice refused.
 * @param conflicts The conflicts there are, by their addresses.
 */
export const conflictFixes = (asked: UpgradeAsked, conflicts: readonly string[]) =>
  served(conflicts.length === 0 ? [] : [{ name: 'Pick a conflict', ...again(asked.call, { conflict: oneOf(conflicts) }) }], asked.factory);

/**
 * A choice for a conflict whose object waits on a proposal: the proposal approved, or declined and the choice made again.
 * @param asked The factory and the choice refused.
 * @param proposal The proposal's name.
 */
export const waitingFixes = (asked: UpgradeAsked, proposal: string) => {
  const args = { name: { value: proposal }, namespace: { value: asked.factory } };
  return served(
    [
      { name: 'Approve the proposal', acts: [{ command: 'proposals approve', args }] },
      { name: 'Decline it and choose again', acts: [{ command: 'proposals decline', args }], ...again(asked.call) },
    ],
    asked.factory,
  );
};

/** The sides of a conflict to choose again: each its fix's name, and how the command says it. */
const SIDES = {
  ours: { name: 'Keep yours', args: { ours: { value: true } } },
  theirs: { name: "Take the template's", args: { theirs: { value: true } } },
  both: { name: 'Take both', args: { both: { value: true } } },
  file: { name: 'Give the text', args: { file: { open: 'file' } } },
} satisfies Readonly<Record<string, { name: string; args: Act['args'] }>>;

/**
 * Choices that compose nothing to propose: one of them made again, a side a fix; and, where hires keep an agent they remove, those fired.
 * @param factory The factory's name.
 * @param conflicts The conflicts to choose for, by their addresses.
 * @param sides The sides that settle it.
 * @param hires The hires that hold it, each `<workflow>/<step>`.
 */
export const chooseFixes = (
  factory: string,
  conflicts: readonly string[],
  sides: readonly (keyof typeof SIDES)[],
  hires: readonly string[] = [],
) =>
  served(
    [
      ...sides.map((side) => ({
        name: SIDES[side].name,
        acts: [{ command: 'factory resolve', args: { factory: { value: factory }, conflict: oneOf(conflicts), ...SIDES[side].args } }],
      })),
      ...(hires.length === 0
        ? []
        : [
            {
              name: hires.length === 1 ? 'Fire its hire' : 'Fire its hires',
              acts: hires.map((hire) => ({
                command: 'delete',
                args: { resource: { value: `hires/${hire.replace('/', '.')}` }, namespace: { value: factory } },
              })),
            },
          ]),
    ],
    factory,
  );

/**
 * A choice given by a file that is not there: another file in its place.
 * @param asked The factory and the choice refused.
 */
export const fileFixes = (asked: UpgradeAsked) =>
  served([{ name: 'Name another file', ...again(asked.call, { file: { open: 'file' } }) }], asked.factory);

/** The hint that leaves an add-on out of the call. */
const LEFT_OUT: RefusalFix = { name: 'Leave the add-on out', hint: 'Ask again without the add-on.' };

/**
 * A workflow an add-on brings under a name the factory has: the factory's own detached, or the add-on left out.
 * @param asked The factory and the call refused.
 */
export const takenNameFixes = (asked: UpgradeAsked) =>
  served([{ name: 'Detach your workflow', acts: [editFactory(asked.factory)], ...again(asked.call) }, LEFT_OUT], asked.factory);

/** What settles a rename refused, by why it is: words, since the name is the call's own to give. */
const RENAMES = {
  BadName: { name: 'Give it another name', hint: 'Name the workflow in lowercase words joined by dashes.' },
  NotAttached: { name: 'Rename what you add', hint: 'Rename only a workflow the same call adds.' },
  NotAWorkflow: { name: 'Keep its name', hint: 'Ask again without renaming it: an agent or a skill is found by its own name.' },
  RenamedTwice: { name: 'Rename it once', hint: 'Give it one new name.' },
  NameTaken: { name: 'Give each its own name', hint: 'Give each workflow a name of its own.' },
} satisfies Readonly<Record<string, RefusalFix>>;

/**
 * A rename of a workflow added that is refused.
 * @param why Why it is.
 */
export const renameFixes = (why: keyof typeof RENAMES) => served([RENAMES[why]]);

/**
 * An add-on that finds a workflow by its own name, which the factory holds under another: the workflow under its name, or no add-on.
 * @param addOn The add-on's name.
 * @param workflow The workflow's own name.
 */
export const plugFixes = (addOn: string, workflow: string) =>
  served([{ name: named(`Keep the name ${workflow}`), hint: `Add ${workflow} under its own name, or leave ${addOn} out.` }]);

/**
 * An add-on whose files changed under the version the factory has.
 * @param name The add-on's name.
 * @param source Where it is taken from.
 * @param from The version the factory has.
 */
export const changedFixes = (name: string, source: string, from: string) =>
  served([keeping({ name, source, from, standing: 'Changed', detaches: false })]);

/**
 * An add-on under a name another has: that one detached first where the factory holds it, or this one left out.
 * @param asked The factory and the call refused.
 * @param name The name both have.
 * @param held Whether the factory holds the other, rather than the same call adding it.
 */
export const replacedFixes = (asked: UpgradeAsked, name: string, held: boolean) =>
  served(
    [...(held ? [{ name: named(`Replace ${name}`), ...previewWith(asked, { detach: { value: [name] } }) }] : []), LEFT_OUT],
    asked.factory,
  );

/**
 * An add-on typed by a name it had before: the call made again with its new one.
 * @param call The call refused.
 * @param typed The add-on as typed.
 * @param now What to type in its place.
 */
export const newNameFixes = (call: RefusedCall, typed: string, now: string) =>
  served([{ name: named(`Name ${now}`), ...again(call, { addOns: { value: [now] } }, { addOns: typed }) }]);

/**
 * An add-on the factory has under its new name and a former one: the former detached.
 * @param asked The factory and the call refused.
 * @param from The former name.
 */
export const heldTwiceFixes = (asked: UpgradeAsked, from: string) => served([without(asked, from)], asked.factory);

/** A binding a person wrote that names a program by its old name: its kind, its name, and the namespace it is in, null for none. */
export type BindingToEdit = {
  readonly kind: 'RoleBinding' | 'ClusterRoleBinding';
  readonly name: string;
  readonly namespace: string | null;
  readonly lines: readonly string[];
};

/**
 * Bindings a person wrote that name a program by the name an upgrade changes: each opened, to add the line that names the new one beside
 * the old, then the upgrade asked again.
 * @param asked The factory and the call refused.
 * @param bindings The bindings, each with the subjects to add.
 */
export const bindingFixes = (asked: UpgradeAsked, bindings: readonly BindingToEdit[]) =>
  served(
    bindings.map(({ kind, name, namespace, lines }) => ({
      name: named(`Edit ${name}`),
      hint: `Add ${lines.join(' and ')} to spec.subjects of the ${kind} ${name}${namespace === null ? '' : ` of ${namespace}`}, beside the old name, then try again.`,
    })),
    asked.factory,
  );

/**
 * An add-on to detach that the factory does not have.
 * @param name The name given.
 */
export const undetachedFixes = (name: string) =>
  served([{ name: named(`Leave ${name} out`), hint: `Ask again without detaching ${name}.` }]);

/**
 * Starts accepted or declined that no workflow suggests.
 * @param unknown The names given.
 * @param suggested The starts there are.
 */
export const startFixes = (unknown: readonly string[], suggested: readonly string[]) =>
  served([
    {
      name: suggested.length === 0 ? 'Name no start' : 'Name a suggested start',
      hint: `Ask again without ${unknown.join(', ')}${suggested.length === 0 ? '' : `, or with one of ${suggested.join(', ')}`}.`,
    },
  ]);

/** What only a person files, asked by an agent's session: words, since the person is who acts. */
export const personFixes = () =>
  served([{ name: 'Have a person file it', hint: 'A person files it, on the board or from their own shell.' }]);

/**
 * An act `admin` does not give, asked by who does not hold the role that does: a holder does it, or the role is handed over, by `nemia
 * bind` for a user, in the factory or in every one, else by a binding written, which words say.
 * @param roles The built-in roles that are lacked.
 * @param user The user who asked; null for an agent, which `nemia bind` names none of.
 * @param factory The factory the act is in; null for the whole store, or a factory not made yet.
 */
export const keptFixes = (roles: readonly string[], user: string | null, factory: string | null) => {
  const all = roles.join(' and ');
  return served([
    { name: 'Ask who holds the role', hint: `Ask a user who holds ${all} to do it: the owner does, and whoever they handed it to.` },
    user !== null
      ? {
          name: roles.length === 1 ? 'Have the role handed over' : 'Have the roles handed over',
          acts: roles.map((role) => ({
            command: 'bind',
            args: {
              role: { value: role },
              user: { value: user },
              ...(factory === null ? { allFactories: { value: true } } : { factory: { value: factory } }),
            },
          })),
        }
      : {
          name: roles.length === 1 ? 'Have the role bound' : 'Have the roles bound',
          hint: `Have who holds ${all} write a ${factory === null ? 'ClusterRoleBinding' : 'RoleBinding'} of the ClusterRole ${all} that names this caller, with nemia apply -f.`,
        },
  ]);
};

/** A commit to fetch where no git place is reached: words, since where it is run is what changes. */
export const fetchFixes = () => served([{ name: 'Run it on the daemon', hint: 'Run it through the daemon, which fetches it.' }]);

/** An add-on that does not go with the factory: it left out. */
export const leftOutFixes = () => served([LEFT_OUT]);

/** A session's token refused where a choice is proposed: words, since where it is run is what changes. */
export const sessionFixes = () =>
  served([{ name: 'Run it elsewhere', hint: 'Run it from the session its run filed, or from your own shell, where no token is set.' }]);

/**
 * A choice made where nothing can propose it: the command line's own.
 * @param factory The factory's name.
 */
export const commandLineFixes = (factory: string) =>
  served(
    [
      {
        name: 'Choose on the command line',
        acts: [
          { command: 'factory resolve', args: { factory: { value: factory }, conflict: { open: 'conflict' }, file: { open: 'file' } } },
        ],
      },
    ],
    factory,
  );

/** A catalog read again, then the call refused, where one was made. */
const catalogRead = (call: RefusedCall | undefined, catalog: string) =>
  ({
    name: 'Read the catalog again',
    acts: [{ command: 'catalogs update', args: { name: { value: catalog } } }],
    ...again(call),
  }) satisfies RefusalFix;

/**
 * A package its catalog does not list: the catalog read again, for one added since.
 * @param call The call refused; undefined where a read refused, which no way out makes again.
 * @param catalog The catalog's name.
 */
export const unlistedFixes = (call: RefusedCall | undefined, catalog: string) => served([catalogRead(call, catalog)]);

/**
 * A repository no catalog held is of, or whose catalogs do not list a template: a catalog added for it, or one read again.
 * @param call The call refused.
 * @param repository The repository's address.
 * @param held The catalogs held of that repository.
 */
export const unheldFixes = (call: RefusedCall, repository: string, held: readonly string[]) =>
  served(
    held.length === 0
      ? [{ name: 'Add its catalog', acts: [{ command: 'catalogs add', args: { source: { value: repository } } }], ...again(call) }]
      : held.map((catalog) => catalogRead(call, catalog)),
  );

/**
 * A block named where a template is asked for: a template named in its place.
 * @param call The call that named it.
 */
export const templateFixes = (call: RefusedCall) =>
  served([{ name: 'Name a template', ...again(call, { template: { open: 'template' } }) }]);
