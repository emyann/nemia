/**
 * A factory made from a template. `nemia factory add --template`, an entry of the command table, served on the api as the Factory's
 * `create`, files `factories/<name>.json` with the template it was made from, its settings given with `--set`, and nothing else
 * (`filedFromTemplate`). The factory controller (`factoryController`, in `controller/factory.verb.ts`, which runs `reconcileOnce` here): on
 * each pass, level-triggered, each factory made from a template is read against its template, its base (`applied/`) rendered once where
 * it is absent, its tree seeded once from the base where it is absent, an upgrade to the version its file wants merged three ways once
 * the person has chosen for each conflict, and an owner's resolution — a Workflow's, an Agent's, a Skill's, a Hire's or the Factory's —
 * proposed by `nemia factory resolve`, has applied (`upgradePass`), and its status written — the version and digest of its base and its
 * conditions, `Applied` and `ConflictsPending` (`reconcileFactory`). Nothing is carried between passes: what a pass does, it reads off
 * the disk. A tree once seeded is the person's, written here again only by an upgrade's merge, and never over a write of theirs made
 * since the merge read it.
 */
import fs from 'node:fs';
import { Cause, Clock, Effect } from 'effect';
import { tried } from '../../runtime-client.ts';
import { shellArg, type Args } from '../../command/command.ts';
import { Conflict as Conflicted, Invalid } from '../../refusal/refusal.ts';
import { DRY_RUN_ALL, type CatalogTrust } from 'objects';
import { clonesOf, FactoryDoor, factoryOrNone, refuseName, volumesGiven } from '../door/factories.store.ts';
import { volumesTrusted, writableRooted } from '../volume/volume.verb.ts';
import { cloned } from '../clones/clones.verb.ts';
import { firstOriginOf, originSetsAt } from './declared.verb.ts';
import { builtinSettings, offeredSettings } from '../settings/declared.verb.ts';
import { startingHolds } from '../../template/index.ts';
import { startingOf } from '../../template/starting.verb.ts';
import { StoreRoot } from '../../config/root.store.ts';
import { FactoryName } from '../factory.model.ts';
import { nemiaWrites } from '../../audit/ledger.store.ts';
import type {
  Factory,
  FactoryAddOn,
  FactoryConditionReason,
  FactoryConditionType,
  FactoryTemplate,
  TemplateAt,
  Volume,
} from '../factory.ts';
import { accessIn, problemLine, type OpenTemplate } from '../../template/template.store.ts';
import { addOnsWanted, assembledAt } from './add-ons.verb.ts';
import { loadRefusals } from './loads.ts';
import { movesListed, movesOffered, settleWords, type Unrendered } from './pins.ts';
import { LOCK_FILE, addOnMoves, lockedDigestIn, lockText, sameAccepts, sameAddOns } from './packages.ts';
import { acceptedInto } from './accepted-wiring.store.ts';
import { catalogPackage, catalogTrust, templateRead, trustedMoves } from './from-catalog.verb.ts';
import { planAskedOf } from '../upgrade/plan-asked.ts';
import { previewWords } from '../upgrade/words-given.ts';
import { installedBy, type Installed } from '../upgrade/installed.ts';
import { addPlanDigest } from '../../adopt/adopt.store.ts';
import { BuiltinTemplates } from '../../template/door/templates.store.ts';
import { builtinPlace, catalogNamed, isBuiltinSource, nameOfSource, sourceGiven } from '../../template/door/templates.ts';
import { declaredSettings, removedOutputLines, type FactorySpec } from '../../template/index.ts';
import {
  appliedDir,
  digestOf,
  programsOf,
  templateDigestOf,
  entriesIn,
  readResolutions,
  appliedSourceDir,
  replaceBase,
  replaceSource,
  stageFolder,
  swapTree,
  treeDir,
  choicesFor,
  choicesHeld,
  proposalsFor,
  type Condition,
  type Entry,
  type Status,
} from './applied.store.ts';
import { BUILTIN_WORKFLOW_NAMES } from '../../folder/folder.store.ts';
import { overlaid, renderFactory, resolveSettings, type Settings } from './index.ts';
import type { SettingsDeclared } from '../../setting/setting.ts';
import { transitionedAt } from './condition-time.ts';
import { generationOf } from '../door/index.ts';
import {
  approveLine,
  baseTemplateOf,
  compose,
  conflictCut,
  conflictOwners,
  mergeBaseOf,
  mergeTrees,
  resolveLine,
  keptChoiceLine,
  sameVersionChange,
  switchTrees,
  takenFromTree,
  resolutionOf,
  ownerOfKey,
  type Choice,
  type Conflict,
  type Switched,
  type TreeFile,
  type TreeMerge,
  type UpgradeResolution,
} from '../upgrade/index.ts';
import type { ProposalPhase } from 'objects';
import { ProposalDoor } from '../../proposal/proposal.store.ts';
import { addTemplateBuiltins } from '../../library/library.verb.ts';
import { skillListsWritten } from '../../skills/skill-list.verb.ts';
import { accessKept, accessSwept } from '../../role/applied.store.ts';
import { movesPersonOnly } from '../upgrade/person-asked.ts';
import { filedByAPerson } from '../upgrade/filer.verb.ts';

/**
 * A template rendered with a factory's settings: its name (its tree's, which the lint holds equal to its manifest's), its version, the
 * settings it rendered with, the files of a tree, each with its bytes, the template's own files as the door read them (`source`, each at
 * `<name>/<path>`), the settings held that neither it nor `offered` declares, dropped (none where nothing was held), every setting it and
 * its add-ons declare (`declared`) and those the workflows offered beside it do (`offered`, as asked), the agent its wiring hires into
 * each `<workflow>/<step>`, and the closeout fields its version says it removes (`spec.upgrade.removedOutputs`).
 */
export type RenderedAt = {
  name: string;
  version: string;
  digest: string;
  params: Settings;
  entries: Entry[];
  source: Entry[];
  dropped: readonly string[];
  declared: SettingsDeclared;
  offered: SettingsDeclared;
  hires: Readonly<Record<string, string>>;
  removedOutputs: readonly string[];
};

/**
 * What a template is rendered with: the `--set` words, each `<key>=<value>`; a factory's own settings they go over, where it is given
 * (`held`); the add-ons assembled with it; and the settings the workflows the factory offers beside the template's own declare
 * (`offeredSettings`), which it may hold too.
 */
type RenderWith = {
  readonly sets: readonly string[];
  readonly held?: Settings;
  readonly addOns?: readonly FactoryAddOn[] | undefined;
  readonly offered: SettingsDeclared;
};

/**
 * The `--set` words that give `params`, each `<key>=<value>`.
 * @param params The factory's settings, by name.
 */
export const setsOf = (params: Settings) => Object.entries(params).map(([key, value]) => `${key}=${String(value)}`) satisfies string[];

/**
 * The template `template`: at its `source`, a folder or an archive by its whole path or the name of a builtin template
 * (`templatePlace`), or, taken from a catalog, in its repository at its commit (`templateRead`), read
 * through the Template door and rendered with `sets`, each `<key>=<value>`, over `held` where it is given — a factory's own settings,
 * those the template or a workflow of `offered` declares kept and the others dropped (`overlaid`) — its files read off its tree; or why
 * it is not: its problems (`nemia template lint`), a setting refused (`resolveSettings`) and what the render refuses (`renderFactory`),
 * every one a line, with the template's version where it was read. With `addOns`, or for a template taken from a catalog, the template
 * and they are assembled first (`assembledAt`), and the files hold the lock file that says so, and a workflow of the result that does not
 * load is a problem too (`loadRefusals`). Nothing is written. Refused as `templatePlace` refuses a name, and as the door refuses a read.
 */
export const renderedAt = Effect.fn('renderedAt')(function* (template: TemplateAt, asked: RenderWith) {
  const { addOns = [] } = asked;
  const read = yield* assembledAt(template, addOns);
  if ('problems' in read) return read satisfies RenderedAt | Unrendered;
  const rendered = yield* tried(() => renderOpened(read.opened, read.digest, asked));
  if ('problems' in rendered) return rendered satisfies RenderedAt | Unrendered;
  if (!addOns.length && template.from === undefined) return acceptedInto(rendered, template.accepts) satisfies RenderedAt | Unrendered;
  const problems = loadRefusals(rendered.entries, rendered.hires, rendered.params);
  if (problems.length) {
    const { version, name, declared, offered } = rendered;
    return { problems, version, name, settings: { declared, offered } } satisfies RenderedAt | Unrendered;
  }
  const { source, from } = template;
  const lock = lockText(
    { name: rendered.name, source, version: rendered.version, digest: read.digest, ...(from === undefined ? {} : { from }) },
    addOns,
  );
  const entries = [...rendered.entries, { path: LOCK_FILE, bytes: Buffer.from(lock) }];
  return acceptedInto({ ...rendered, entries }, template.accepts) satisfies RenderedAt | Unrendered;
});

/**
 * The digest of what `base` held when the status `last` was written, judged by the packages as they are now: the template at `source`
 * rendered with the settings and the add-ons `last` recorded, one nothing declares any longer left out. Where they no longer render, an
 * add-on's old version gone from its place, the base's own digest where its lock file names the template `now` was rendered from, so the
 * template did not change under it; else none.
 * @param template The template's source, as the factory records it, and its pin where a catalog's.
 * @param last The status, by the settings and the add-ons it recorded.
 * @param base The files of the base.
 * @param now The factory as it is to be, rendered.
 */
export const recordedDigest = Effect.fn('recordedDigest')(function* (
  template: TemplateAt,
  last: Pick<Status, 'params' | 'addOns' | 'accepts'>,
  base: readonly Entry[],
  now: RenderedAt,
) {
  const at = { source: template.source, from: template.from, accepts: last.accepts } satisfies TemplateAt;
  const read = yield* renderedOrNot(renderedAt(at, { sets: [], held: last.params, addOns: last.addOns, offered: now.offered }));
  if (!('problems' in read)) return templateDigestOf(read.entries);
  const locked = lockedDigestIn(base.find((entry) => entry.path === LOCK_FILE)?.bytes.toString('utf8'));
  return locked === now.digest ? templateDigestOf(base) : undefined;
});

/** The template opened as `read`, rendered with what is asked, or why it is not (`renderedAt`). */
function renderOpened(read: OpenTemplate, digest: string, { sets: given, held, offered }: RenderWith) {
  if (read.problems.length)
    return { problems: read.problems.map(problemLine), name: read.name } satisfies RenderedAt | Unrendered as RenderedAt | Unrendered;
  const spec = (read.folder.documents.get('nemia.yaml') as { spec: FactorySpec }).spec;
  const declared = declaredSettings(read.folder, read.text);
  const { sets, dropped } = held === undefined ? { sets: given, dropped: [] } : overlaid(declared, held, given, offered);
  const { settings: params, refusals } = resolveSettings(declared, sets, offered);
  const unrendered = { version: spec.version, name: read.name, settings: { declared, offered } };
  if (refusals.length)
    return { problems: refusals, ...unrendered, settingRefused: true } satisfies RenderedAt | Unrendered as RenderedAt | Unrendered;
  const rendered = renderFactory(read, params, BUILTIN_WORKFLOW_NAMES);
  if (rendered.refusals.length)
    return { problems: rendered.refusals, ...unrendered } satisfies RenderedAt | Unrendered as RenderedAt | Unrendered;
  const entries: Entry[] = [
    ...rendered.files.map((file) => ({ path: file.path, bytes: Buffer.from(file.text) })),
    ...rendered.copies.map((copy) => {
      const from = read.file(copy.from);
      return { path: copy.path, bytes: Buffer.from(from.bytes), mode: from.mode };
    }),
  ];
  const source: Entry[] = read.files.map((file) => ({
    path: `${read.name}/${file.path}`,
    bytes: Buffer.from(file.bytes),
    mode: file.mode,
  }));
  const { hires } = rendered.wiring;
  const removedOutputs = spec.upgrade?.removedOutputs ?? [];
  const settings = { params, dropped, declared, offered };
  return { name: read.name, version: spec.version, digest, ...settings, entries, source, hires, removedOutputs } satisfies
    | RenderedAt
    | Unrendered as RenderedAt | Unrendered;
}

/**
 * Why the workflows of the template `read` do not load, each setting at its default, a line each (`loadRefusals`): none where they do, and
 * none where a setting has no default, since no value is known to fill it with. What `nemia template lint` says past the files alone.
 * @param read The template opened, which passes its check.
 */
export function unloadedWorkflows(read: OpenTemplate) {
  const { settings, refusals } = resolveSettings(declaredSettings(read.folder, read.text), [], {});
  if (refusals.length) return [];
  const rendered = renderOpened(read, '', { sets: setsOf(settings), offered: {} });
  return 'problems' in rendered ? rendered.problems : loadRefusals(rendered.entries, rendered.hires, rendered.params);
}

/** A condition, as Kubernetes words one. */
const condition = (type: FactoryConditionType, status: boolean, reason: FactoryConditionReason, message: string) =>
  ({
    type,
    status: status ? 'True' : 'False',
    reason,
    message,
  }) satisfies Condition;

/** No upgrade is under way, so nothing waits to be merged. */
const NO_CONFLICTS = condition('ConflictsPending', false, 'NoUpgrade', 'No upgrade is under way, so no change waits to be merged.');

/**
 * `render` as an answer that cannot fail: what it rendered, or, for whatever stopped it, its words as the one problem.
 * @param render The render to run, which may fail or die.
 */
export const renderedOrNot = <R>(render: Effect.Effect<RenderedAt | Unrendered, unknown, R>) =>
  render.pipe(Effect.catchCause((cause) => Effect.succeed({ problems: [messageOf(Cause.squash(cause))] }))) satisfies Effect.Effect<
    RenderedAt | Unrendered,
    never,
    R
  > as Effect.Effect<RenderedAt | Unrendered, never, R>;

/** The words of what was thrown or failed. */
const messageOf = (err: unknown) => (err instanceof Error ? err.message : String(err));

/**
 * The template `source` as `factory` reads it: rendered, or the `Applied` condition that says why it is not; and the template's name,
 * wherever it was read, even where it does not render or is at another version, else where its source fixes it (`nameOfSource`, a
 * builtin's), so a builtin gone or renamed still names the base it rendered.
 */
const templateNow = Effect.fn('templateNow')(function* (factory: Factory & { template: FactoryTemplate }) {
  const { source, version } = factory.template;
  const params = factory.settings ?? {};
  const catalog = catalogNamed(source)?.catalog;
  const fix =
    catalog === undefined ? `nemia template lint ${builtinPlace(source, yield* BuiltinTemplates)}` : `nemia catalogs update ${catalog}`;
  const offered = yield* offeredSettings(factory, yield* StoreRoot);
  const read = yield* renderedOrNot(renderedAt(factory.template, { sets: setsOf(params), addOns: factory.template.addOns, offered }));
  return { now: conditionOf(factory, version, fix, read), named: read.name ?? nameOfSource(source) };
});

/**
 * The render `read` as `factory`, applied at `version`, takes it: rendered, or the `Applied` condition that says why it is not. A template
 * at another version is said first, even where it does not render with the factory's settings as they are: a version that dropped or
 * added a setting is one to upgrade to, which settles the settings, and not a template to mend; add-ons that moved with it are named, or
 * each one no move settles, with what to do of it first. The factory's settings are named where the board previews this upgrade there. At
 * the version wanted, add-ons that only have to move are `AddOnDrift`: nothing is broken, and an upgrade moves them.
 */
function conditionOf(factory: Factory & { template: FactoryTemplate }, version: string, fix: string, read: RenderedAt | Unrendered) {
  const moves = 'problems' in read ? movesOffered(read.addOns) : [];
  const settle = 'problems' in read ? settleWords(read.addOns, factory.template.addOns ?? []) : '';
  const inSettings = read.version === version || isBuiltinSource(factory.template.source);
  const next = (to: string | undefined) =>
    `Its runs go on as they are. Preview the upgrade ${inSettings ? "in the factory's settings, or " : ''}with ${previewWords(factory.name, { to, words: [], moves })}`;
  if (read.version !== undefined && read.version !== version)
    return condition(
      'Applied',
      false,
      'VersionDrift',
      `The template is at version ${read.version}, and ${factory.name} was applied at ${version}${moves.length ? `, and its add-ons have other versions: ${movesListed(moves)}` : ''}.${settle} ${next(read.version)}; or put the template back at ${version}.`,
    ) satisfies RenderedAt | Condition as RenderedAt | Condition;
  if (moves.length)
    return condition(
      'Applied',
      false,
      'AddOnDrift',
      `${factory.name}'s add-ons have other versions: ${movesListed(moves)}. ${next(undefined)}.`,
    ) satisfies RenderedAt | Condition as RenderedAt | Condition;
  if ('problems' in read) {
    const more = read.problems.length > 1 ? ` (and ${read.problems.length - 1} more: ${fix})` : '';
    return condition('Applied', false, 'TemplateInvalid', `The template does not render: ${read.problems[0]}${more}`) satisfies
      | RenderedAt
      | Condition;
  }
  return read satisfies RenderedAt | Condition;
}

/**
 * Whether two setting sets give the same value to every name.
 * @param a One setting set, by name.
 * @param b The other setting set, by name.
 */
export const sameParams = (a: Settings, b: Settings) =>
  Object.keys(a).length === Object.keys(b).length && Object.entries(a).every(([key, value]) => b[key] === value);

/**
 * The `Applied` condition of a base whose template's digest (`templateDigestOf`) is `base`, against the template rendered now (`now`) and
 * the status last written.
 */
function appliedOf(factory: Factory & { template: FactoryTemplate }, base: string, now: RenderedAt, last: Status | undefined) {
  if (base === templateDigestOf(now.entries))
    return condition(
      'Applied',
      true,
      'Rendered',
      `The base holds ${factory.template.source} at ${now.version}; the tree is yours to change.`,
    ) satisfies Condition;
  if (last !== undefined && !sameParams(last.params, factory.settings ?? {}))
    return condition(
      'Applied',
      false,
      'ParamsChanged',
      `The settings in ${factory.name}'s file differ from those its base was rendered with, and the template's files changed under version ${now.version} too: its base and tree are left as they are. Give the template a new version for its change and upgrade with the parameters, nemia factory upgrade ${factory.name} --to <version> --dry-run --set <key>=<value>, then the line it prints; or put the template's files back, and the next pass merges the parameters.`,
    ) satisfies Condition;
  return condition(
    'Applied',
    false,
    'ContentChanged',
    `The template's files changed under version ${now.version}: give the template a new version for the change, or put its files back.`,
  ) satisfies Condition;
}

/** The `Applied` condition of a base that is not the template rendered now, where no status names the version it was applied at. */
const unknownOf = ({ name, template }: Factory & { template: FactoryTemplate }) =>
  condition(
    'Applied',
    false,
    'VersionUnknown',
    `${name}'s base is not ${template.source} at ${template.version}, and no status names the version it was applied at: its base and tree are left as they are. Name that version, nemia factory upgrade ${name} --to <it> [--template <name|folder|archive>], and the next pass checks it against the base.`,
  ) satisfies Condition;

/** The conditions of a factory whose base holds the template as an upgrade merged it, the tree holding the merge. */
const upgraded = (factory: Factory & { template: FactoryTemplate }, version: string) =>
  [
    condition(
      'Applied',
      true,
      'Upgraded',
      `The base holds ${factory.template.source} at ${version}, and the tree its merge with your changes; the tree is yours to change.`,
    ),
    condition('ConflictsPending', false, 'Merged', `The upgrade to ${version} is merged, so no change waits to be merged.`),
  ] satisfies Condition[];

/** The phase of each proposal `resolutions.json` names, by its name, as read now: `gone` where the store holds it no more. */
export type ProposalPhases = Readonly<Record<string, ProposalPhase | 'gone'>>;

/** An owner's resolution as a pass reads it: the proposal named for it, by name and phase now, where one is, and what it is to it. */
export type OwnerResolved = {
  readonly proposal?: { readonly name: string; readonly phase: ProposalPhase | 'gone' };
  readonly resolution: UpgradeResolution;
};

/**
 * An upgrade's merge as the pass and `nemia factory resolve` read it: the merge, the key of the owner whose proposal resolves each of its
 * conflicts by address (`conflictOwners`, `ownerKey`), and each such owner's resolution, by the proposal `proposals` names for it and its
 * phase in `phases` (`resolutionOf`).
 */
export type UpgradeMerge = {
  readonly merge: TreeMerge;
  readonly owners: ReadonlyMap<string, string>;
  readonly resolved: ReadonlyMap<string, OwnerResolved>;
};

/**
 * The tree `ours` of the factory `factory` merged with `base` and the render `theirs` three ways, or, for a switch, with `theirs` alone:
 * where an owner with conflicts has a resolution that applied (`taken`), merged again with that owner's files taken from the tree for
 * the render's (`takenFromTree`), so its conflicts are settled by what the proposal wrote. Each owner's files are its own, so the order
 * its proposals applied in changes nothing. Pure.
 * @param factory The factory's name, which the owners of conflicts are keyed under.
 * @param base The files of the base, the template as last applied.
 * @param ours The files of the factory's tree.
 * @param theirs The files of the template rendered now.
 * @param switched Whether the upgrade switches to another template, so the base takes no part.
 * @param proposals The name of the proposal that resolves each owner's conflicts, by the owner's key.
 * @param phases Each proposal's phase now, by its name, `gone` where the store holds it no more.
 */
export function upgradeMerge(
  factory: string,
  base: readonly TreeFile[],
  ours: readonly TreeFile[],
  theirs: readonly TreeFile[],
  switched: boolean,
  proposals: Readonly<Record<string, string>>,
  phases: ProposalPhases,
) {
  const mergeOf = (render: readonly TreeFile[]) => (switched ? switchTrees(ours, render) : mergeTrees(base, ours, render));
  const sides = [switched ? [] : base, ours, theirs];
  const first = mergeOf(theirs);
  const firstOwners = conflictOwners(first.conflicts, factory, ...sides);
  const resolved = new Map<string, OwnerResolved>();
  for (const owner of new Set(firstOwners.values())) {
    const name = proposals[owner];
    const proposal = name === undefined ? undefined : { name, phase: phases[name] ?? ('gone' as const) };
    const resolution = resolutionOf(proposal === undefined ? undefined : { phase: proposal.phase });
    resolved.set(owner, proposal === undefined ? { resolution } : { proposal, resolution });
  }
  const taken = [...resolved].filter(([, r]) => r.resolution === 'taken').map(([owner]) => owner);
  if (!taken.length) return { merge: first, owners: firstOwners, resolved };
  const merge = mergeOf(takenFromTree(theirs, ours, taken, factory));
  return { merge, owners: conflictOwners(merge.conflicts, factory, ...sides), resolved };
}

/**
 * `choices` without those for a conflict an owner's proposal resolves (`owners`): the draft it was composed from, never the merge.
 * @param choices The person's choices, by a conflict's address.
 * @param owners The key of the owner whose proposal resolves each conflict, by its address.
 */
const choicesUnowned = (choices: Readonly<Record<string, Choice>>, owners: ReadonlyMap<string, string>) =>
  Object.fromEntries(Object.entries(choices).filter(([at]) => !owners.has(at))) satisfies Readonly<Record<string, Choice>> as Readonly<
    Record<string, Choice>
  >;

/**
 * The owner a key names as a person reads it: `the Agent reviewer`.
 * @param key The owner's key (`ownerKey`).
 */
export const ownerSaid = (key: string) => {
  const owner = ownerOfKey(key);
  return `the ${owner.kind} ${owner.name}`;
};

/**
 * The line that settles the conflict `conflict` of the factory `name`: where an owner's proposal resolves it, the approve line while the
 * proposal waits; once it ended unapplied, the resolve line again for a conflict whose choice no longer holds, and, where every choice of
 * the owner's conflicts still holds (`choices`), one line that proposes the owner again from them, said by its first conflict alone; else
 * the resolve line. None for a held conflict that is not its owner's first.
 */
function settleLine(name: string, conflict: Conflict, read: UpgradeMerge, choices: Readonly<Record<string, Choice>>) {
  const owner = read.owners.get(conflict.at);
  const resolved = owner === undefined ? undefined : read.resolved.get(owner);
  const proposal = resolved?.proposal;
  if (owner !== undefined && proposal !== undefined && resolved?.resolution === 'proposed')
    return `${ownerSaid(owner)} waits on its resolution's proposal ${proposal.name}: ${approveLine(name, proposal.name)}`;
  if (proposal !== undefined && resolved?.resolution === 'refused') {
    const why = `its proposal ${proposal.name} ${proposal.phase === 'gone' ? 'is gone' : `was ${proposal.phase}`}`;
    const own = read.merge.conflicts.map((c) => c.at).filter((at) => read.owners.get(at) === owner);
    const held = choices[conflict.at];
    if (held === undefined) return `${resolveLine(name, conflict.at)} again, since ${why} or the conflict changed`;
    if (own.every((at) => choices[at] !== undefined))
      return own.sort()[0] === conflict.at
        ? `${keptChoiceLine(name, conflict.at, held)} to propose ${ownerSaid(owner ?? '')} again from your kept choices, since ${why}`
        : undefined;
    return undefined;
  }
  return resolveLine(name, conflict.at);
}

/** A pending conflict as the status keeps it: its sides cut (`conflictCut`), and the proposal its resolution waits on, where one is. */
function conflictKept(conflict: Conflict, read: UpgradeMerge) {
  const owner = read.owners.get(conflict.at);
  const proposal = owner === undefined ? undefined : read.resolved.get(owner)?.proposal;
  return proposal === undefined
    ? conflictCut(conflict)
    : { ...conflictCut(conflict), proposal: { name: proposal.name, phase: proposal.phase === 'gone' ? null : proposal.phase } };
}

/**
 * The conditions of an upgrade from `from` waiting on the person's choice for each conflict of `pending`, each with the line that settles
 * it (`settleLine`) once; where it is a switch onto another template (`switched`), saying so, and that it has no common base.
 */
function waiting(
  factory: Factory & { template: FactoryTemplate },
  from: string,
  pending: readonly Conflict[],
  switched: Switched | undefined,
  read: UpgradeMerge,
  choices: Readonly<Record<string, Choice>>,
) {
  const { name, template } = factory;
  const count = `${pending.length} conflict${pending.length === 1 ? '' : 's'}`;
  const what =
    switched !== undefined
      ? `switched from ${switched.from} ${from} to ${switched.to} ${template.version}, another template, with no common base`
      : from === template.version
        ? `given its new settings or add-ons at ${from}`
        : `upgraded from ${from} to ${template.version}`;
  const diff = `nemia factory upgrade ${name} --to ${template.version}${switched === undefined ? '' : ` --template ${template.source}`} --dry-run`;
  return [
    condition(
      'Applied',
      false,
      'UpgradePending',
      `${name} waits to be ${what}: ${count} wait for a choice (${diff} shows each). Its base and tree are left as they are until each has one.`,
    ),
    condition(
      'ConflictsPending',
      true,
      'Conflicts',
      `${count} of the ${switched === undefined ? 'upgrade' : 'switch'} to ${template.version} wait for a choice: ${[...new Set(pending.map((c) => settleLine(name, c, read, choices)).filter((line) => line !== undefined))].join('; ')}.`,
    ),
  ] satisfies Condition[] as Condition[];
}

/**
 * Whether an upgrade is due: the base was applied at a known version, does not hold the template now, and the version wanted is
 * another, or the template now is another than the one the base holds (a switch, whatever the versions), or, at the same version, the
 * base is still the template rendered with the settings it was recorded with (`recorded`), so the settings alone changed
 * (`sameVersionChange`). `digest` is the base's, as its template made it (`templateDigestOf`).
 */
const upgradeDue = (
  factory: Factory & { template: FactoryTemplate },
  now: RenderedAt,
  digest: string,
  last: Status | undefined,
  recorded: string | undefined,
) =>
  typeof last?.version === 'string' &&
  digest !== templateDigestOf(now.entries) &&
  (last.version !== factory.template.version ||
    mergeBaseOf(last.template, now.name) === 'none' ||
    sameVersionChange({ base: digest, recorded, wanted: templateDigestOf(now.entries), moved: false }) === 'params');

/**
 * The upgrade of `factory` from the version its base `base` holds (`last`) to the render `now`, as a pass reads it, writing nothing: the
 * tree's files `ours`, the switch onto another template where it is one, the person's choices for this version and template, and the
 * merge (`upgradeMerge`), an owner whose resolution's proposal applied, by `phases`, taken from the tree.
 */
function upgradeRead(
  home: string,
  factory: Factory & { template: FactoryTemplate },
  now: RenderedAt,
  base: readonly Entry[],
  last: Status & { version: string },
  phases: ProposalPhases,
) {
  const { name, template } = factory;
  const ours = entriesIn(treeDir(home, name));
  const switched: Switched | undefined =
    last.template !== undefined && mergeBaseOf(last.template, now.name) === 'none' ? { from: last.template, to: now.name } : undefined;
  const merging = { from: last.version, to: template.version, template: now.name, base: digestOf(base) };
  const resolutions = readResolutions(home, name);
  const read = upgradeMerge(name, base, ours, now.entries, switched !== undefined, proposalsFor(resolutions, merging), phases);
  return { ours, switched, choices: choicesHeld(choicesFor(resolutions, merging), resolutions?.seen, read.merge.conflicts), read };
}

/**
 * The upgrade of a factory from the version its base holds (`last`) to the one its file wants, the template rendered at it (`now`): its
 * tree merged three ways with its base, or with no base where the template now is another than the base's (`switchTrees`), an owner
 * whose resolution's proposal applied taken from the tree (`upgradeMerge`, read with the proposals' `phases`), and the person's choices
 * for the version and the template composed into it, but those for an owner's conflicts, which its proposal resolves. While a conflict
 * has none, only the status is written, naming each and the proposal it waits on; once every one has, the tree is swapped for the merge
 * where no one wrote it since it was read, then the base for the render, then the status. A pass that stops between them composes the
 * same tree on the next.
 */
const upgradePass = Effect.fn('upgradePass')(function* (
  home: string,
  factory: Factory & { template: FactoryTemplate },
  now: RenderedAt,
  base: Entry[],
  last: Status & { version: string },
  at: string,
  phases: ProposalPhases,
) {
  const { name, template } = factory;
  const { ours, switched, choices, read } = upgradeRead(home, factory, now, base, last, phases);
  const composed = compose(read.merge, choicesUnowned(choices, read.owners));
  if ('pending' in composed) {
    const status: Status = {
      version: last.version,
      ...(last.template === undefined ? {} : { template: last.template }),
      digest: digestOf(base),
      ...heldOf(last),
      conditions: waiting(factory, last.version, composed.pending, switched, read, choices),
      upgrade: { from: last.version, to: template.version, conflicts: composed.pending.map((c) => conflictKept(c, read)) },
    };
    return stamped(status, last, at, factory);
  }
  const broken = mergeBreaks(composed.entries, ours, now);
  if (broken.length) {
    const more = broken.length > 1 ? ` (and ${broken.length - 1} more)` : '';
    const own = mergeBreaks(now.entries, ours, now).includes(broken[0] ?? '');
    const why = own ? `the template at ${template.version} breaks a workflow` : 'merged with your changes, it breaks a workflow';
    const status: Status = {
      version: last.version,
      ...(last.template === undefined ? {} : { template: last.template }),
      digest: digestOf(base),
      ...heldOf(last),
      conditions: [
        condition(
          'Applied',
          false,
          'MergeBreaks',
          `The upgrade to ${template.version}: ${why}, so the tree is left as it is: ${broken[0]}${more} Correct ${own ? 'the template' : 'the tree or your choices'}, or take the upgrade back.`,
        ),
      ],
    };
    return stamped(status, last, at, factory);
  }
  const swapped = yield* nemiaWrites(
    home,
    name,
    Effect.sync(() => swapTree(home, name, composed.entries, digestOf(ours))),
  );
  if (!swapped) return last;
  replaceSource(home, name, now.source);
  replaceBase(home, name, now.entries);
  const status: Status = {
    version: now.version,
    template: now.name,
    digest: digestOf(now.entries),
    ...askedOf(factory),
    conditions: upgraded(factory, now.version),
  };
  return stamped(status, last, at, factory);
});

/**
 * What the merged tree `merged` breaks that the tree `ours` now does not, a line each: a workflow that does not load, and a file that
 * still names a closeout field the version removed (`removedOutputLines`). What an upgrade must not break, the whole factory checked
 * after the merge, so what was already broken before it does not hold the upgrade back.
 * @param merged The files of the tree the upgrade composed.
 * @param ours The files of the tree now.
 * @param now The template rendered at the version wanted, whose hires and settings fill the steps and which says what it removed.
 */
export function mergeBreaks(merged: readonly Entry[], ours: readonly Entry[], now: RenderedAt) {
  const broken = (files: readonly Entry[]) => [
    ...loadRefusals(
      files.map((file) => ({ path: file.path, bytes: file.bytes, mode: file.mode ?? 0o644 })),
      now.hires,
      now.params,
    ),
    ...removedOutputLines(files, now.removedOutputs),
  ];
  const before = new Set(broken(ours));
  return broken(merged).filter((line) => !before.has(line));
}

/**
 * `status` as the pass at `at` writes it over `last`, what the file held: each condition stamped with when its status last moved, against
 * the condition of its type `last` held (`transitionedAt`), and the generation of `factory` the pass read (`observedGeneration`). Decided
 * from what the pass read alone, so two passes that observe the same keep the same time.
 */
function stamped(status: Status, last: Status | undefined, at: string, factory: Pick<Factory, 'generation'>) {
  const conditions = status.conditions.map((c) => {
    const before = last?.conditions.find((was) => was.type === c.type);
    const held = before === undefined ? null : { status: before.status, lastTransitionTime: before.lastTransitionTime ?? null };
    return { ...c, lastTransitionTime: transitionedAt(held, c.status, at) };
  });
  return { ...status, conditions, observedGeneration: generationOf(factory) };
}

/**
 * `status` with the `AccessApplied` condition `access` says, stamped as the others are against the one `last` held: the access the tree
 * carries, kept after the tree is settled.
 */
function withAccess(status: Status, access: Condition, last: Status | undefined, at: string) {
  const before = last?.conditions.find((was) => was.type === access.type);
  const held = before === undefined ? null : { status: before.status, lastTransitionTime: before.lastTransitionTime ?? null };
  const stamp = { ...access, lastTransitionTime: transitionedAt(held, access.status, at) };
  return { ...status, conditions: [...status.conditions.filter((c) => c.type !== access.type), stamp] } satisfies Status;
}

/** The settings and the add-ons `last` recorded, as a status that keeps its base says them again. */
const heldOf = ({ params, addOns, accepts }: Status) => ({
  params,
  ...(addOns === undefined ? {} : { addOns }),
  ...(accepts === undefined ? {} : { accepts }),
});

/** The settings and the add-ons `factory` asks, as the status of a base that holds them says. */
const askedOf = ({ settings = {}, template: { addOns, accepts } }: Factory & { template: FactoryTemplate }) => ({
  params: settings,
  ...(addOns === undefined ? {} : { addOns }),
  ...(accepts === undefined ? {} : { accepts }),
});

/** Whether `factory` asks the settings and the add-ons `last` recorded. */
const sameAsked = (factory: Factory & { template: FactoryTemplate }, last: Status) =>
  sameParams(last.params, factory.settings ?? {}) &&
  sameAddOns(last.addOns, factory.template.addOns) &&
  sameAccepts(last.accepts, factory.template.accepts);

/** The `Applied` condition of a pass that merges nothing: the render's problem, else a version no status names, else `appliedOf`'s. */
function observedOf(
  factory: Factory & { template: FactoryTemplate },
  now: RenderedAt | Condition,
  digest: string | null,
  version: string | null,
  last: Status | undefined,
) {
  if ('type' in now) return now satisfies Condition;
  if (digest !== null && version === null) return unknownOf(factory) satisfies Condition;
  return appliedOf(factory, digest ?? '', now, last) satisfies Condition;
}

/** Whether the last status says the base it holds now came by an upgrade to `version`. */
const cameByUpgrade = (last: Status | undefined, version: string) =>
  last?.version === version && last.conditions.some((c) => c.type === 'Applied' && c.reason === 'Upgraded');

/**
 * One templated factory brought to its template: its base rendered where absent, then its tree seeded from its base where absent, an
 * upgrade merged where one is due (`upgradePass`), and its status written where it changed. The version its base holds is the template's
 * wherever the base is its render, else the one last written, else unknown, said by its own condition. The proposals the upgrade's
 * resolutions name are read as they are now (`phasesNamed`), so an owner's conflicts are taken once its proposal applied. The status it
 * observed. The builtin skills its tree's agents give are added to its record of library adds, where it keeps one
 * (`addTemplateBuiltins`).
 */
export const reconcileFactory = Effect.fn('reconcileFactory')(function* (factory: Factory & { template: FactoryTemplate }) {
  const home = yield* StoreRoot;
  const { now, named } = yield* templateNow(factory);
  const door = yield* FactoryDoor;
  const name = FactoryName.read(factory.name);
  const last = yield* door.status.read(name);
  const recorded = yield* recordedOf(factory, now, last);
  const phases = yield* phasesNamed(factory.name, readResolutions(home, factory.name)?.proposals ?? {});
  const at = new Date(yield* Clock.currentTimeMillis).toISOString();
  const settled = yield* reconciledWith(home, factory, now, named, at, recorded, phases, last);
  const access = factory.tree === undefined ? undefined : yield* accessKept(factory.name, accessIn(factory.tree));
  const status = access === undefined ? settled : withAccess(settled, access, last, at);
  if (status !== last) yield* door.status.write(name, status);
  if (factory.tree !== undefined) addTemplateBuiltins(home, factory.name, factory.tree);
  return status;
});

/**
 * The files of the tree the upgrade of the factory `name` under way composes, as a pass will write it once each conflict has a choice
 * (`upgradePass`): every clean merge, each owner whose resolution's proposal applied taken from the tree, and each choice the person made
 * for this version and template, an owner's among them; a conflict with no choice yet taken as the tree holds it. Written nowhere: no
 * base is rendered, no status written. None where `name` is no factory made from a template, its template does not render at the version
 * wanted, its base is absent, or no upgrade is due. What a conflict's resolution is checked against as it applies (`applyProgram`).
 */
const composedOf = Effect.fn('composedOf')(function* (name: string) {
  const home = yield* StoreRoot;
  const filed = yield* factoryOrNone(name);
  if (filed?.template === undefined) return undefined;
  const factory = { ...filed, template: filed.template };
  const { now } = yield* templateNow(factory);
  const base = entriesIn(appliedDir(home, name));
  if ('type' in now || !base.length) return undefined;
  const last = yield* (yield* FactoryDoor).status.read(FactoryName.read(name));
  const recorded = yield* recordedOf(factory, now, last);
  if (typeof last?.version !== 'string' || !upgradeDue(factory, now, templateDigestOf(base), last, recorded)) return undefined;
  const phases = yield* phasesNamed(name, readResolutions(home, name)?.proposals ?? {});
  const { choices, read } = upgradeRead(home, factory, now, base, { ...last, version: last.version }, phases);
  const unchosen = Object.fromEntries(read.merge.conflicts.map((c) => [c.at, 'ours'] satisfies [string, Choice]));
  const composed = compose(read.merge, { ...unchosen, ...choices });
  return {
    entries: 'entries' in composed ? composed.entries : undefined,
    choices,
    conflicts: read.merge.conflicts.map((c) => c.at),
  };
});

/**
 * The files of the tree the upgrade of the factory `name` under way composes (`composedOf`): what a conflict's resolution is checked
 * against as it applies (`applyProgram`). None where no upgrade is due, as `composedOf` says.
 * @param name The factory's name.
 */
export const upgradeComposed = (name: string) => Effect.map(composedOf(name), (c) => c?.entries);

/**
 * The choices of the upgrade of the factory `name` that still hold (`choicesHeld`), and the address of each conflict the merge has now:
 * what tells a failed resolution's proposal whether its owner can be proposed again from the kept choices. None where no upgrade is due.
 * @param name The factory's name.
 */
export const upgradeHeld = (name: string) => Effect.map(composedOf(name), (c) => c && { choices: c.choices, conflicts: c.conflicts });

/**
 * The phase now of each proposal of the factory `factory` that `proposals` names, read through the Proposal door: `gone` where the store
 * holds none of that name, or the name is no proposal's.
 */
export const phasesNamed = Effect.fn('phasesNamed')(function* (factory: string, proposals: Readonly<Record<string, string>>) {
  const door = (yield* ProposalDoor).proposals;
  const phases: Record<string, ProposalPhase | 'gone'> = {};
  for (const name of new Set(Object.values(proposals))) {
    const read = yield* door.read(factory, name).pipe(Effect.catchTag('Invalid', () => Effect.succeed(undefined)));
    phases[name] = read?.status.phase ?? 'gone';
  }
  return phases;
});

/**
 * The digest of the template rendered now (`now`) at the version `last` names, with the settings `last` recorded rather than the
 * file's: read only where the file wants that version of that template with other settings, so a pass can tell a change of the
 * settings alone from a template changed under its version (`sameVersionChange`); none where it is not read or does not render.
 */
const recordedOf = Effect.fn('recordedOf')(function* (
  factory: Factory & { template: FactoryTemplate },
  now: RenderedAt | Condition,
  last: Status | undefined,
) {
  if ('type' in now || last?.version !== factory.template.version || sameAsked(factory, last)) return undefined;
  if (mergeBaseOf(last.template, now.name) === 'none') return undefined;
  return yield* recordedDigest(factory.template, last, entriesIn(appliedDir(yield* StoreRoot, factory.name)), now);
});

/**
 * The name of the template a base holds (`baseTemplateOf`): `rendered` where the base is the render; else the status's `last`; else, while
 * no upgrade is under way, `named`, the template the factory's file names.
 */
const namedBase = (
  factory: Factory & { template: FactoryTemplate },
  rendered: string | undefined,
  last: Status | undefined,
  named: string | undefined,
) =>
  baseTemplateOf({
    rendered,
    recorded: last?.template,
    idle: typeof last?.version === 'string' && last.version === factory.template.version && last.upgrade === undefined,
    named,
  });

/**
 * `factory` brought to its template as rendered now (`now`), or as the condition that says why it is not, `named` the name of the
 * template its file names where it was read (`reconcileFactory`). The status names the template the base holds (`baseTemplateOf`).
 */
const reconciledWith = Effect.fn('reconciledWith')(function* (
  home: string,
  factory: Factory & { template: FactoryTemplate },
  now: RenderedAt | Condition,
  named: string | undefined,
  at: string,
  recorded: string | undefined,
  phases: ProposalPhases,
  last: Status | undefined,
) {
  if (!('type' in now)) stageFolder(appliedDir(home, factory.name), now.entries, true);
  const base = entriesIn(appliedDir(home, factory.name));
  if (base.length && !fs.existsSync(treeDir(home, factory.name)))
    yield* nemiaWrites(
      home,
      factory.name,
      Effect.sync(() => stageFolder(treeDir(home, factory.name), base, false)),
    );
  const digest = base.length ? digestOf(base) : null;
  if (!('type' in now) && base.length && upgradeDue(factory, now, templateDigestOf(base), last, recorded))
    return yield* upgradePass(home, factory, now, base, last as Status & { version: string }, at, phases);
  return observed(home, factory, now, base, digest, last, named, at);
});

/**
 * The status of a pass that merges nothing, written where it changed: the version and the template its base holds, its digest, its
 * settings and its conditions (`reconciledWith`).
 */
function observed(
  home: string,
  factory: Factory & { template: FactoryTemplate },
  now: RenderedAt | Condition,
  base: readonly Entry[],
  digest: string | null,
  last: Status | undefined,
  named: string | undefined,
  at: string,
) {
  const made = base.length ? templateDigestOf(base) : null;
  const current = !('type' in now) && made === templateDigestOf(now.entries);
  if (current && !fs.existsSync(appliedSourceDir(home, factory.name))) stageFolder(appliedSourceDir(home, factory.name), now.source, true);
  const version = base.length ? (current ? now.version : (last?.version ?? null)) : null;
  const template = base.length ? namedBase(factory, current ? now.name : undefined, last, named) : undefined;
  const status: Status = {
    version,
    ...(template === undefined ? {} : { template }),
    digest,
    ...(current || last === undefined ? askedOf(factory) : heldOf(last)),
    conditions:
      current && cameByUpgrade(last, now.version)
        ? upgraded(factory, now.version)
        : [observedOf(factory, now, made, version, last), NO_CONFLICTS],
  };
  return stamped(status, last, at, factory);
}

/** One pass: every factory of the store made from a template, reconciled (`reconcileFactory`). The factories reconciled, by name. */
export const reconcileOnce = Effect.fn('reconcileOnce')(function* () {
  const done: string[] = [];
  const filed = yield* (yield* FactoryDoor).factories.listed();
  for (const factory of filed) {
    if ('error' in factory || factory.template === undefined) continue;
    const templated = factory as Factory & { template: FactoryTemplate };
    yield* reconcileFactory(templated).pipe(
      Effect.catchCause((cause) => Effect.logWarning(`The factory ${factory.name} could not be reconciled: ${Cause.pretty(cause)}`)),
    );
    done.push(factory.name);
  }
  const live = filed.flatMap((f) => ('error' in f || (f.template !== undefined && f.tree !== undefined) ? [f.name] : []));
  yield* accessSwept(live).pipe(
    Effect.catchCause((cause) => Effect.logWarning(`The access of removed factories could not be swept: ${Cause.pretty(cause)}`)),
  );
  return done;
});

/** The words under `key`, or none. */
const textOf = (args: Args, key: string) => {
  const value = args[key];
  return (typeof value === 'string' ? value : undefined) satisfies string | undefined;
};

/** The words given under the flag `key` that takes many, in order. */
const manyOf = (args: Args, key: string) => {
  const value = args[key];
  return (Array.isArray(value) ? value.map(String) : []) satisfies string[];
};

/**
 * The add-ons the template at `at` lists as its factory's start that are attached to the factory `name` made with `volumes`
 * (those whose origin condition holds on `firstOriginOf`), pinned as `nemia factory upgrade --add-on` pins them (`addOnsWanted`), and the
 * `--set` words they give, in order. Refused `Invalid`, nothing filed, where the listing does not pass (`startingProblems`).
 * @param at The template's source and, taken from a catalog, its pin.
 * @param name The factory's name, said in a refusal.
 * @param volumes The volumes the factory is given, in order.
 */
export const startedFor = Effect.fn('startedFor')(function* (at: TemplateAt, name: string, volumes: readonly Volume[]) {
  const starting = yield* startingOf(yield* templateRead(at));
  if (starting.problems.length) return yield* Effect.fail(refusedMaking(at.source, name, starting.problems));
  const origin = firstOriginOf(volumes);
  const started = starting.listed.filter(({ entry }) => startingHolds(entry, origin));
  const addOns = started.length
    ? yield* addOnsWanted([], {
        factory: name,
        attach: started.map(({ entry }) => entry.name),
        detach: [],
        renames: [],
        verb: 'nemia factory add',
        notDone: 'Nothing was filed.',
      })
    : [];
  return { addOns, sets: started.flatMap(({ values }) => values.map((one) => `${one.key}=${String(one.value)}`)) };
});

/** `Invalid`: `source` cannot make `name`, each of `problems` a line, nothing filed. */
const refusedMaking = (source: string, name: string, problems: readonly string[]) =>
  new Invalid({
    message: `${source} cannot make ${name}, with ${problems.length} problem${problems.length === 1 ? '' : 's'}:\n${problems.join('\n')}\nNothing was filed.`,
    details: { kind: 'Factory', name },
  });

/**
 * What `nemia factory add --template` filed: the factory, its repositories, its file, the template it was made from and the folder or
 * archive it was read at, and the tree it runs from.
 */
type Applied = { name: string; volumes: readonly Volume[]; file: string; template: FactoryTemplate; place: string; tree: string };

/**
 * What `nemia factory add --template --dry-run` previews: the factory and the template it would be made from, pinned where a
 * catalog's, what it installs on the machine, the trust label of its catalog, the plan's digest and the line that makes it.
 */
export type AddPlanned = {
  kind: 'add';
  name: string;
  template: FactoryTemplate;
  installs: Installed;
  trust?: CatalogTrust;
  personOnly?: true;
  digest: string;
  line: string;
};

/**
 * The template `given`, as the factory records it: a catalog's `<name>@<catalog>` kept as typed and pinned to the commit its catalog read,
 * else the builtin's name or the folder's whole path. Refused `Invalid` for a block, which is no template, and as `catalogPackage` refuses.
 * @param given The `--template` word as typed.
 * @param name The factory's name, said in a refusal.
 * @param notDone What a refusal says was not done.
 */
export const templateTaken = Effect.fn('templateTaken')(function* (given: string, name: string, notDone: string) {
  if (catalogNamed(given)?.block !== undefined)
    return yield* Effect.fail(
      new Invalid({
        message: `${given} is a ${catalogNamed(given)?.block} a catalog lists, not a template: name a template, <name>@<catalog>, or take the block with nemia factory upgrade --block. ${notDone}`,
        details: { kind: 'Factory', name, causes: [{ reason: 'FieldValueInvalid', field: 'template' }] },
      }),
    );
  const from = yield* catalogPackage(given, 'template');
  return {
    source: from === undefined ? sourceGiven(given) : given,
    ...(from === undefined ? {} : { from }),
  } satisfies TemplateAt;
});

/** What a factory made from `render` installs, all of it new: the preview of an add. */
const installsOfAdd = (render: RenderedAt) =>
  installedBy([], render.entries, render.hires, { before: {}, now: render.params }, { before: new Map(), now: programsOf(render.entries) });

/**
 * The line that makes the factory `name` from `given` as `args` ask it, with `last` words after: its volumes, each `--set`, `--no-trust`.
 */
const addLine = (name: string, given: string, args: Args, last: readonly string[]) =>
  `nemia factory add ${[
    name,
    '--template',
    given,
    ...manyOf(args, 'volumes').flatMap((volume) => ['--volume', volume]),
    ...manyOf(args, 'sets').flatMap((set) => ['--set', set]),
    ...(args.noTrust === true ? ['--no-trust'] : []),
    ...last,
  ]
    .map(shellArg)
    .join(' ')}`;

/**
 * The refusal of an add of `name` from the catalog's template `given` with no plan, or the plan `plan` of another, naming the preview.
 */
const addRefused = (name: string, given: string, args: Args, plan: string | undefined) => {
  const preview = addLine(name, given, args, ['--dry-run']);
  const details = { kind: 'Factory', name } as const;
  return plan === undefined
    ? new Invalid({
        message: `nemia factory add: ${given} comes from a catalog's repository and brings code the factory's steps run, so it is made only by a plan a person previewed: ${preview} prints it and the line to type, which carries --plan <digest>. Nothing was filed.`,
        details,
      })
    : new Conflicted({
        message: `nemia factory add: --plan ${plan} is not the plan of ${name} now: the catalog's commit, the template or its settings changed since it was previewed: preview it again, ${preview}. Nothing was filed.`,
        details,
      });
};

/**
 * The factory `args` name, made from the template `given` with the add-ons it lists as its start where their origin condition holds
 * (`startedFor`), attached as an upgrade's `--add-on` attaches them, and with `--set`'s settings, after those the starting add-ons give
 * and those its first writable volume sets (`originSetsAt`), so a person's own win. Refused, before anything is written: the volumes
 * (`volumesGiven`); a template that does not pass its check, a setting not declared, of the wrong type or required and not given,
 * and what the render refuses (`Invalid`, every one at once); a template a catalog lists with no `--plan` (`Invalid`) or the plan of
 * another (`Conflict`), each naming the preview; then as `addFactory` refuses. Under `--dry-run` it writes nothing and answers the
 * preview (`AddPlanned`).
 */
const applied = Effect.fn('applied')(function* (args: Args, given: string) {
  const name = textOf(args, 'name') ?? '';
  const home = yield* StoreRoot;
  const volumes = yield* tried(() => {
    refuseName(name, 'add');
    return volumesGiven(home, name, manyOf(args, 'volumes'), process.cwd());
  });
  const at = yield* templateTaken(given, name, 'Nothing was filed.');
  const { source } = at;
  const { addOns, sets: startingSets } = yield* startedFor(at, name, volumes);
  const sets = [...startingSets, ...(yield* originSetsAt(at, volumes)), ...manyOf(args, 'sets')];
  const read = yield* renderedAt(at, { sets, addOns, offered: builtinSettings() });
  if ('problems' in read) return yield* Effect.fail(refusedMaking(source, name, read.problems));
  const template = {
    source,
    version: read.version,
    ...(at.from === undefined ? {} : { from: at.from }),
    ...(addOns.length ? { addOns } : {}),
  } satisfies FactoryTemplate;
  const trust = at.from === undefined ? null : yield* catalogTrust(at.from);
  const digest = addPlanDigest(name, read, template);
  const asked = planAskedOf({ write: 'add', catalog: at.from !== undefined, trust, runs: false, otherwise: false });
  const installs = installsOfAdd(read);
  const moves = yield* trustedMoves(addOnMoves([], addOns), addOns);
  const personOnly = movesPersonOnly(moves, addOns, installs.runs.length > 0, { from: at.from, trust });
  if (args.dryRun === DRY_RUN_ALL)
    return {
      kind: 'add',
      name,
      template,
      installs,
      ...(trust === null ? {} : { trust }),
      ...(personOnly ? { personOnly: true as const } : {}),
      digest,
      line: addLine(name, given, args, asked ? ['--plan', digest] : []),
    } satisfies AddPlanned;
  yield* filedByAPerson(personOnly, name, addLine(name, given, args, ['--plan', digest]), 'Nothing was filed.');
  if (asked && textOf(args, 'plan') !== digest) return yield* Effect.fail(addRefused(name, given, args, textOf(args, 'plan')));
  const tree = treeDir(home, name);
  yield* cloned(clonesOf(volumes), name);
  yield* writableRooted(volumes, 'Nothing was filed.');
  const factory: Factory = {
    name,
    volumes,
    workflows: [],
    hires: {},
    schedules: {},
    template,
    ...(Object.keys(read.params).length ? { settings: read.params } : {}),
    tree,
  };
  const file = yield* (yield* FactoryDoor).factories.create(factory);
  yield* skillListsWritten(home, name);
  const place = builtinPlace(source, yield* BuiltinTemplates);
  return { name, volumes, file, template, place, tree } satisfies Applied;
});

/**
 * `nemia factory add --template`: a factory filed from the template `given`, its writable volumes then trusted unless `--no-trust`
 * (`volumesTrusted`); the daemon renders its tree. Under `--dry-run`, the preview of it, nothing written.
 * @param args What `factory add` was handed: the name, volumes, `--set` words, `--no-trust`, `--plan` and `--dry-run`.
 * @param given The template's name, folder, archive, or `<name>@<catalog>`.
 */
export const filedFromTemplate = Effect.fn('filedFromTemplate')(function* (args: Args, given: string) {
  const filed = yield* applied(args, given);
  if ('kind' in filed) return filed;
  return { ...filed, trusts: yield* volumesTrusted(filed.volumes, args.noTrust === true, filed.name) };
});
