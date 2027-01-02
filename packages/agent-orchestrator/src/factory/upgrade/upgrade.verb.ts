/**
 * A templated factory's upgrade, as the command line asks it: `nemia factory upgrade --dry-run` previews the merge of its tree with the
 * template at
 * another version, rendered with the factory's settings overlaid by each `--set`, and writes nothing (`previewed`); `nemia factory
 * upgrade` writes the version wanted, the template's source where `--template` names one, and the settings it rendered with, into the
 * factory's file alone (`FACTORY_UPGRADE`), and the factory controller merges it; `nemia factory resolve` writes the person's choice for
 * one conflict into `resolutions.json` (`FACTORY_RESOLVE`), and, for a conflict an object of the tree owns (`resolvedBy`: a Workflow, an
 * Agent, a Skill, a Hire or the Factory), once each conflict of that owner has one, proposes the owner as the choices compose it
 * (`ownerObjects`), a Proposal of it at its version now, by the caller its session's token names (`sessionCaller`), and records
 * it beside the
 * choices by the owner's key (`ownerKey`); the controller merges once each other conflict — a carried file's, the wiring's other keys', a
 * file's that is not text — has a choice and each such proposal applied. A run in flight keeps the folders frozen on its record.
 */
import fs from 'node:fs';
import path from 'node:path';
import { tried } from '../../runtime-client.ts';
import { DRY_RUN_ALL, FACTORY_RESOLVE_WORDS, FACTORY_UPGRADE_WORDS, type CatalogTrust } from 'objects';
import { shellArg, type Args } from '../../command/command.ts';
import type { Served } from '../../command/entry.verb.ts';
import { Conflict, Invalid, NotFound } from '../../refusal/refusal.ts';
import { BLANK } from './blank.ts';
import { firstAddOnsAsked, firstAddOnsTaken, startsAccepted } from './blank.verb.ts';
import { declaredAt, declaredFor, unwalledNow, type Unwalled } from './declared.verb.ts';
import { choiceOf } from './choice.ts';
import { ownerObjects } from './owner-spec.ts';
import { acceptedAtOf, startsWanted, type Suggested } from './suggested.ts';
import type { Relied } from './relied.ts';
import { bindingsBehind, broughtServersHeld, reliedOn } from './relied.verb.ts';
import { ResolutionProposer } from './proposer.verb.ts';
import { textIn } from '../../folder/folder.ts';
import { StoreRoot } from '../../config/root.store.ts';
import { FactoryDoor, filedFactory } from '../door/factories.store.ts';
import { FactoryName } from '../factory.model.ts';
import { templatePlace } from '../../template/door/templates.store.ts';
import { catalogNamed, nameOfSource } from '../../template/door/templates.ts';
import { planAskedOf } from './plan-asked.ts';
import { movesPersonOnly } from './person-asked.ts';
import { filedByAPerson } from './filer.verb.ts';
import { instructionChanged } from './instruction-asked.ts';
import { keptJudged } from '../../role/kept.verb.ts';
import { Clock, Effect } from 'effect';
import type { Factory, FactoryAddOn, FactoryTemplate, TemplateAt } from '../factory.ts';
import { addOnsWanted } from '../applied/add-ons.verb.ts';
import { givesSecretsWrite, installedBy, runsOrGiven, type Installed } from './installed.ts';
import { breaksSaid, installsSaid, movesSaid, personSaid, rewritesSaid, suggestsSaid, unwalledSaid } from './plan-said.verb.ts';
import { addOnMoves, renamesSince, sameAccepts, type AddOnMove } from '../applied/packages.ts';
import {
  conflictFixes,
  downgradeFixes,
  fileFixes,
  otherVersionFixes,
  passFixes,
  previewFixes,
  resolveCall,
  sameVersionFixes,
  unfiledFixes,
  untemplatedFixes,
  type UpgradeAsked,
  upgradeCall,
  versionFixes,
  waitingFixes,
} from '../../fixes/index.ts';
import type { Rename } from '../../../contracts/workflow-renames.contract.ts';
import { askedWords, attachGiven, renamesGiven, setsGiven, textOf, wordsGiven } from './words-given.ts';
import { picksSaid, unpickedRefusal, unrenderedRefusal } from './unrendered.ts';
import { sameVersionOf, setsMove, switchOf } from './same-version.verb.ts';
import { offeredSettings } from '../settings/declared.verb.ts';
import { catalogFollowing, catalogTrust, templateTaken, trustedMoves } from '../applied/from-catalog.verb.ts';
import { phasesNamed, ownerSaid, upgradeMerge, type UpgradeMerge } from '../applied/applied.verb.ts';
import { homeJudged, renderedAt, renderedOrNot, setsOf, type RenderedAt } from '../applied/rendered.verb.ts';
import {
  appliedDir,
  digestOf,
  entriesIn,
  readResolutions,
  choicesFor,
  choicesHeld,
  conflictDigest,
  proposalsFor,
  resolutionsFile,
  treeDir,
  programsOf,
  resolutionsPutBack,
  writeResolutions,
  type Entry,
} from '../applied/applied.store.ts';
import {
  compareVersions,
  compose,
  mergeBaseOf,
  mergeTrees,
  ownerOfKey,
  sidesRenamed,
  switchTrees,
  type Choice,
  type MergeAt,
  type SameVersionKind,
  type PlanNext,
  type Switched,
  type TreeMerge,
  type ResolutionOwner,
} from './index.ts';
import type { Unrendered } from '../applied/pins.ts';
import type { Status } from '../applied/applied.store.ts';
import { planDigest } from '../../adopt/adopt.store.ts';

/** A factory made from a template. */
type Templated = Factory & { template: FactoryTemplate };

/**
 * What an upgrade to `to` is asked of: the factory, the version its base holds where a status names it, the template's source, its
 * render at `to`, and, where the render is of another template than the one the base holds, both by name (a switch, merged with no
 * common base); where `to` is the version the base holds, of the same template, what it asks (`sameVersionOf`).
 */
type Asked = {
  factory: Templated;
  from: string | undefined;
  to: string;
  source: string;
  at: TemplateAt;
  trust: CatalogTrust | null;
  render: RenderedAt;
  base: Entry[];
  switched?: Switched;
  same?: SameVersionKind;
  addOns: readonly FactoryAddOn[];
  moves: readonly AddOnMove[];
  accepts: readonly string[];
  removed: readonly string[];
  unwalled: Unwalled | undefined;
};

/** A version as a template declares it: three numbers, `x.y.z`. */
const VERSION = /^\d+\.\d+\.\d+$/;

/**
 * The templated factory `factory`, read through the door, rendered once: its base, the version it holds where its status names it, and
 * the status, read beforehand (`status`). Refused: one made from no template, one not rendered.
 */
function rendered(home: string, factory: Factory, status: Status | undefined, verb: string, notDone: string) {
  const name = factory.name;
  if (factory.template === undefined)
    throw new Invalid({
      message: `${verb}: ${name} is not made from a template, so it has none to upgrade. ${notDone}`,
      details: { kind: 'Factory', name, remedies: untemplatedFixes(name) },
    });
  const base = entriesIn(appliedDir(home, name));
  if (!base.length)
    throw new Conflict({
      message: `${verb}: ${name} is not rendered yet, so there is no base to merge with. ${notDone}`,
      details: { kind: 'Factory', name, remedies: passFixes() },
    });
  return { factory: factory as Templated, from: status?.version ?? undefined, base, status };
}

/** Every path `factory` holds already, in its tree and its base: a home file among them is shown, and never why an upgrade is refused. */
const homeHeld = (factory: Templated) =>
  Effect.flatMap(StoreRoot, (home) =>
    tried(() => [...entriesIn(treeDir(home, factory.name)), ...entriesIn(appliedDir(home, factory.name))].map((entry) => entry.path)),
  );

/**
 * The template `at` rendered with `factory`'s settings: those the template or a workflow the factory offers declares (`offeredSettings`)
 * overlaid by the `--set` words of `args`, the others dropped (`overlaid`). Refused where it is at another version than `to`, or does
 * not render, in the words of the upgrade `args` ask.
 */
const renderTo = Effect.fn('renderTo')(function* (
  verb: string,
  factory: Templated,
  at: TemplateAt,
  to: string,
  notDone: string,
  args: Args,
  addOns: readonly FactoryAddOn[],
  picks: readonly string[],
) {
  const sets = setsGiven(args);
  const params = factory.settings ?? {};
  const offered = yield* offeredSettings(factory, yield* StoreRoot);
  const rendered = yield* renderedOrNot(renderedAt(at, { sets, held: params, was: factory.template.addOns, addOns, offered }));
  const read = homeJudged(rendered, yield* homeHeld(factory));
  const call = upgradeCall(factory.name, args);
  return yield* judgedTo({ verb, factory, at, to, notDone, args, call, picks }, read);
});

/** What a render is judged for: the upgrade asked, its refusals' words, the call to make again, and the add-ons the version declares. */
type JudgedAsked = {
  verb: string;
  factory: Templated;
  at: TemplateAt;
  to: string;
  notDone: string;
  args: Args;
  call: UpgradeAsked['call'];
  picks: readonly string[];
};

/** The render `read` of the template asked, refused where it is at another version than `to`, or does not render (`renderTo`). */
const judgedTo = Effect.fn('judgedTo')(function* (asked: JudgedAsked, read: RenderedAt | Unrendered) {
  const { verb, factory, at, to, notDone, args, call, picks } = asked;
  const { source } = at;
  const catalog = at.from === undefined ? undefined : catalogNamed(source)?.catalog;
  if (read.version !== undefined && read.version !== to)
    return yield* Effect.fail(
      new Conflict({
        message: `${verb}: ${source}${at.from === undefined ? '' : ` at ${at.from.commit.slice(0, 7)}`} is at version ${read.version}, not ${to}. ${notDone}`,
        details: { kind: 'Factory', name: factory.name, remedies: otherVersionFixes({ factory: factory.name, call }, to, catalog) },
      }),
    );
  if ('problems' in read) return yield* Effect.fail(unrenderedRefusal({ factory, to, source, args, call, picks, verb, notDone }, read));
  return read;
});

/**
 * The template an upgrade to `to` reads: `given` (`--template`), a catalog's pinned to the commit its catalog read; else the template the
 * factory has, and, where it is a catalog's and `--to` is given, the one the held catalog of its repository last
 * read (`catalogFollowing`), whatever that catalog is called now. Refused `NotFound` where `given` names no builtin template or catalog
 * package, or no held catalog is of the repository.
 */
const upgradeTemplate = Effect.fn('upgradeTemplate')(function* (
  factory: Templated,
  given: string | undefined,
  follows: boolean,
  call: UpgradeAsked['call'],
  notDone: string,
) {
  const { source, from } = factory.template;
  if (given === undefined)
    return from === undefined || !follows
      ? ({ source, ...(from === undefined ? {} : { from }) } satisfies TemplateAt)
      : ({ source, from: yield* catalogFollowing(source, from, call) } satisfies TemplateAt);
  const taken = yield* templateTaken(given, factory.name, notDone, call);
  if (taken.from === undefined) yield* templatePlace(taken.source);
  return taken;
});

/** What an upgrade is asked of, as `renderedWith` reads it. */
type RenderAsked = {
  factory: Templated;
  from: string | undefined;
  to: string;
  status: Status | undefined;
  at: TemplateAt;
  args: Args;
  asks: { attach: readonly string[]; detach: readonly string[]; renames: readonly Rename[] };
  verb: string;
  notDone: string;
};

/**
 * The factory's add-ons once the upgrade is done and the template rendered with them: those asked, and those the version's declaration
 * picks (`declaredFor`) ahead of every other, as starting add-ons are, since they take over what the template itself held, where the
 * upgrade is no switch, the render read again with them. A `--detach` of an add-on the declaration would pick is taken as the word
 * that it is not. Refused where an add-on a declaration picks does not assemble, naming the declaration.
 */
const renderedWith = Effect.fn('renderedWith')(function* (asked: RenderAsked) {
  const { factory, from, to, status, at, args, asks, verb, notDone } = asked;
  const { source } = at;
  const call = upgradeCall(factory.name, args);
  const declared = yield* declaredFor(at, { factory, from, to, status, detach: asks.detach });
  const had = factory.template.addOns ?? [];
  const skipped = asks.detach.filter((name) => !had.some((one) => one.name === name) && declared.holding.includes(name));
  const addOns = yield* addOnsWanted(had, {
    factory: factory.name,
    attach: asks.attach,
    detach: asks.detach.filter((name) => !skipped.includes(name)),
    renames: asks.renames,
    verb,
    notDone,
    call,
  });
  const picked = declared.picks.length
    ? yield* addOnsWanted([], {
        factory: factory.name,
        attach: declared.picks.map((one) => one.name),
        detach: [],
        renames: [],
        verb,
        notDone,
        call,
      }).pipe(Effect.mapError((error) => unpickedRefusal({ factory: factory.name, call }, source, declared.picks, error)))
    : [];
  const attached = [...picked, ...addOns.filter((one) => !picked.some((other) => other.name === one.name))];

  const picks = declared.picks.map((one) => one.name);
  const render = yield* renderTo(verb, factory, at, to, notDone, args, attached, picks).pipe(
    Effect.mapError((error) =>
      error instanceof Invalid && declared.picks.length
        ? new Invalid({
            message: `${error.message}\n${picksSaid(source, declared.picks)}`,
            details: error.details,
          })
        : error,
    ),
  );
  return { attached, render, declared };
});

/**
 * The upgrade of the factory `args` name to `--to`, as `verb` asks it, refused in order before anything is written: the factory, one made
 * from no template (`Invalid`) and one not rendered (`Conflict`); a `--to` that is no `x.y.z` (`Invalid`); a `--template` naming no
 * builtin template (`NotFound`, `templatePlace`); a template at another version
 * than `--to` (`Conflict`, naming `--template`); a template that does not render with the factory's settings overlaid by each
 * `--set` (`Invalid`, a `--set` of a key neither it nor a workflow the factory offers declares among them); a `--template` while the
 * status names a version but not yet the template the base holds, no upgrade waiting (`Conflict`, until the daemon's next pass
 * names it); the version its base holds asked again, the same content or another (`Conflict`); and a downgrade without `--downgrade`
 * where `downgrades` (`Conflict`); and a binding a person wrote that a program's rename would leave behind (`bindingsBehind`). A switch
 * onto a template of another name is judged by no version: its numbers are another template's.
 * Where no status names the version its base holds, any `--to` is taken: the controller checks it against the base.
 */
const upgradeAsked = Effect.fn('upgradeAsked')(function* (args: Args, verb: string, notDone: string, downgrades = true) {
  const home = yield* StoreRoot;
  const filed = yield* filedFactory(textOf(args, 'factory') ?? '', 'upgrade');
  const last = yield* (yield* FactoryDoor).status.read(FactoryName.read(filed.name));
  const { factory, from, base, status } = yield* tried(() => rendered(home, filed, last, verb, notDone));
  const call = upgradeCall(factory.name, args);
  const asks = { attach: attachGiven(args), detach: wordsGiven(args, 'detach'), renames: renamesGiven(args) };
  const starts = { accept: wordsGiven(args, 'accept'), decline: wordsGiven(args, 'decline') };
  const to =
    textOf(args, 'to') ??
    (setsGiven(args).length + asks.attach.length + asks.detach.length + starts.accept.length + starts.decline.length
      ? factory.template.version
      : undefined);
  if (to === undefined || !VERSION.test(to))
    return yield* Effect.fail(
      new Invalid({
        message: `${verb} takes the version to upgrade to, three numbers, or a change at the version applied. ${notDone}`,
        details: {
          kind: 'Factory',
          name: factory.name,
          causes: [{ reason: 'FieldValueInvalid', field: 'spec.template.version' }],
          remedies: versionFixes({ factory: factory.name, call }),
        },
      }),
    );
  const given = textOf(args, 'template');
  const taken = yield* upgradeTemplate(factory, given, textOf(args, 'to') !== undefined, call, notDone);
  const held = factory.template.accepts ?? [];
  const wanted = startsWanted({ held, ...starts });
  const at = { ...taken, ...(wanted.length ? { accepts: wanted } : {}) } satisfies TemplateAt;
  const { source } = at;
  const trust = at.from === undefined ? null : yield* catalogTrust(at.from);
  const { attached, render, declared } = yield* renderedWith({ factory, from, to, status, at, args, asks, verb, notDone });
  const accepts = yield* startsAccepted(render.entries, { held, ...starts, factory: factory.name, verb, notDone });
  if (given !== undefined && typeof status?.version === 'string' && status.template === undefined && status.upgrade === undefined)
    return yield* Effect.fail(yield* unnamedBase(verb, factory, given, notDone));
  const switched = switchOf(status, render);
  const same = yield* sameVersionOf(
    at,
    status,
    base,
    render,
    switched,
    attached,
    setsMove(setsGiven(args), render.params, factory.settings),
  );
  const behind = yield* bindingsBehind({ factory: factory.name, call }, renamesSince(base, render.renames), verb, notDone);
  if (behind !== undefined) return yield* Effect.fail(behind);
  const moves = yield* movesPicked(addOnMoves(factory.template.addOns, attached, render.renames, render.gaveWay), attached, declared.picks);
  const { countsOnWall } = switched === undefined ? declared : yield* declaredAt(at);
  const unwalled = countsOnWall ? yield* unwalledNow() : undefined;
  return yield* tried(() =>
    upgradeChecked(
      {
        factory,
        from,
        to,
        source,
        at,
        trust,
        render,
        base,
        switched,
        addOns: attached,
        moves,
        accepts,
        removed: declared.removed,
        unwalled,
        ...(same ? { same } : {}),
      },
      verb,
      notDone,
      downgrades,
      args,
    ),
  );
});

/** `moves` with the trust label of each catalog, by `attached`, and the words the version's declaration picked an add-on by, by `picks`. */
const movesPicked = Effect.fnUntraced(function* (
  moves: readonly AddOnMove[],
  attached: readonly FactoryAddOn[],
  picks: readonly { name: string; when: string }[],
) {
  return (yield* trustedMoves(moves, attached)).map((move) => {
    const when = picks.find((one) => one.name === move.name)?.when;
    return when === undefined ? move : { ...move, when };
  });
});

/**
 * The refusal of an upgrade naming `given` while `factory`'s status names no template its base holds: where the template its file names
 * cannot be read, and its source fixes no name, no pass can name it until it is put back; else the daemon's next pass names it.
 */
const unnamedBase = Effect.fn('unnamedBase')(function* (verb: string, factory: Templated, given: string, notDone: string) {
  const { source } = factory.template;
  const params = factory.settings ?? {};
  const own = yield* renderedOrNot(
    renderedAt(factory.template, { sets: setsOf(params), offered: yield* offeredSettings(factory, yield* StoreRoot) }),
  );
  const why = `${factory.name}'s status does not name the template its base was rendered from yet, so whether ${given} is another template, to merge with no common base, cannot be told`;
  if ('problems' in own && own.name === undefined && nameOfSource(source) === undefined)
    return new Conflict({
      message: `${verb}: ${why}, and no pass can name it: ${source}, the template ${factory.name}'s file names, cannot be read (${own.problems[0] ?? 'it is not there'}). ${notDone}`,
      details: { kind: 'Factory', name: factory.name, remedies: passFixes(source) },
    });
  return new Conflict({
    message: `${verb}: ${why}. ${notDone}`,
    details: { kind: 'Factory', name: factory.name, remedies: passFixes() },
  });
});

/** The factory `name` and the call that previews the upgrade `args` ask, for the ways out of a refusal. */
const asOf = (name: string, args: Args) => ({ factory: name, call: upgradeCall(name, args) }) satisfies UpgradeAsked;

/**
 * The upgrade `asked`, refused where it asks the version its base holds again — already applied, or a template changed under it — rather
 * than a change of its settings alone, or a downgrade not asked for (`upgradeAsked`).
 */
function upgradeChecked(asked: Asked, verb: string, notDone: string, downgrades: boolean, args: Args) {
  const { factory, from, to } = asked;
  if (asked.switched !== undefined) return asked;
  if (to === from && asked.same !== 'params')
    throw new Conflict({
      message:
        asked.same === 'applied'
          ? `${verb}: ${factory.name} is already applied at ${to}: its base holds the template at ${to}. ${notDone}`
          : `${verb}: ${factory.name} was applied at ${to}, and the template at ${to} now renders other content: a template changed under the same version is no upgrade. ${notDone}`,
      details: { kind: 'Factory', name: factory.name, ...(asked.same === 'applied' ? {} : { remedies: sameVersionFixes() }) },
    });
  if (downgrades && from !== undefined && compareVersions(to, from) < 0 && args.downgrade !== true)
    throw new Conflict({
      message: `${verb}: ${to} is below ${from}, the version ${factory.name} was applied at, and a downgrade is only made where it is asked for. ${notDone}`,
      details: { kind: 'Factory', name: factory.name, remedies: downgradeFixes(asOf(factory.name, args)) },
    });
  return asked;
}

/**
 * What files the upgrade `asked` as `args` give it: the line, the plan's digest, and the settings it drops. The line carries
 * `--template` where one was given, each `--set`, `--plan` where the upgrade changes the factory's settings — a `--set` given or a
 * setting dropped — or is a switch (`planRequired`), and `--downgrade` where it is one of the same template.
 */
function nextOf(home: string, asked: Asked, args: Args) {
  const { factory, from, to, source, render } = asked;
  const digest = planDigest(factory, render, source, asked.switched?.from);
  const words = [
    factory.name,
    '--to',
    to,
    ...askedWords(args, source),
    ...(planRequired(asked, args) ? ['--plan', digest] : []),
    ...(asked.switched === undefined && from !== undefined && compareVersions(to, from) < 0 ? ['--downgrade'] : []),
  ];
  const removed = render.dropped.filter((key) => asked.removed.includes(key));
  const dropped = render.dropped.filter((key) => !asked.removed.includes(key));
  return { line: `nemia factory upgrade ${words.map(shellArg).join(' ')}`, digest, dropped, ...(removed.length ? { removed } : {}) };
}

/**
 * Whether the upgrade `asked` as `args` give it changes the factory's settings or its add-ons, whose code its steps then run, or is a
 * switch, whose every line asks a choice (`planReasons`).
 */
const planReasons = (asked: Asked, args: Args) =>
  asked.switched !== undefined ||
  asked.moves.length > 0 ||
  setsGiven(args).length > 0 ||
  asked.render.dropped.length > 0 ||
  !sameAccepts(asked.factory.template.accepts, asked.accepts);

/** What the upgrade `asked` installs beyond what the factory had, as its install summary lists it. */
const installsNew = (asked: Asked) => {
  const { factory, base, render } = asked;
  const programs = { before: programsOf(base), now: programsOf(render.entries) };
  return installedBy(base, render.entries, render.hires, { before: factory.settings ?? {}, now: render.params }, programs);
};

/** Whether the upgrade `asked` is filed only by a person (`movesPersonOnly`). */
const personOnlyOf = (asked: Asked) =>
  movesPersonOnly(asked.moves, asked.addOns, installsNew(asked), { ...asked.at, trust: asked.at.from === undefined ? null : asked.trust });

/**
 * Whether the upgrade `asked` as `args` give it is held to its preview's `--plan`: for the reasons `planReasons` says, and besides where
 * it takes a catalog's template that runs something new, and nobody vouched for the catalog, or brings a role that sets the factory's
 * Secrets, whatever its template (`planAskedOf`).
 */
const planRequired = (asked: Asked, args: Args) => {
  const installs = installsNew(asked);
  return planAskedOf({
    write: 'upgrade',
    catalog: asked.at.from !== undefined,
    trust: asked.at.from === undefined ? null : asked.trust,
    runs: asked.at.from !== undefined && runsOrGiven(installs),
    setsSecrets: givesSecretsWrite(installs),
    otherwise: planReasons(asked, args),
  });
};

/** What the upgrade `asked` as `args` give it does that a person previews first (`planRequired`), as its refusal says it. */
const plannedWhy = (asked: Asked, args: Args) => {
  const { name } = asked.factory;
  if (asked.switched !== undefined)
    return `switches ${name} from ${asked.switched.from} onto ${asked.switched.to}, another template, with no common base`;
  if (givesSecretsWrite(installsNew(asked))) return `brings a role that sets ${name}'s Secrets`;
  if (planReasons(asked, args)) return `rewrites ${name}'s settings or its add-ons`;
  return `runs something new from ${asked.source}, a catalog's template nobody vouched for`;
};

/**
 * The upgrade `asked`, held to the plan a person previewed: refused where it needs one (`planRequired`) and no `--plan` is given
 * (`Invalid`), and where a `--plan` given is not the plan of the upgrade now (`Conflict`); each naming the preview to run.
 */
function planHeld(home: string, asked: Asked, args: Args, verb: string, notDone: string) {
  const plan = textOf(args, 'plan');
  if (plan === undefined) {
    if (!planRequired(asked, args)) return asked;
    throw new Invalid({
      message: `${verb}: this upgrade ${plannedWhy(asked, args)}, so it files only a plan a person previewed. ${notDone}`,
      details: { kind: 'Factory', name: asked.factory.name, remedies: previewFixes(asOf(asked.factory.name, args)) },
    });
  }
  if (plan !== planDigest(asked.factory, asked.render, asked.source, asked.switched?.from))
    throw new Conflict({
      message: `${verb}: --plan ${plan} is not the plan of ${asked.factory.name}'s upgrade now — the factory's file, the template, its version, the settings or the render changed since it was previewed. ${notDone}`,
      details: { kind: 'Factory', name: asked.factory.name, remedies: previewFixes(asOf(asked.factory.name, args)) },
    });
  return asked;
}

/**
 * The merge of the factory's tree with its base and `render`, three ways; or, for a switch, with `render` alone, with no common base; the
 * programs renamed since the base under their new names on both sides (`sidesRenamed`), and the tree's files that names them (`rewrites`).
 */
const mergeOf = (home: string, name: string, held: readonly Entry[], render: RenderedAt, switched: Switched | undefined) => {
  const { base, ours, rewrites } = sidesRenamed(name, held, entriesIn(treeDir(home, name)), renamesSince(held, render.renames));
  return { rewrites, merge: switched === undefined ? mergeTrees(base, ours, render.entries) : switchTrees(ours, render.entries) };
};

/** What `nemia factory upgrade --dry-run` previews of a templated factory: the factory, the versions, the merge, and what files it. */
type Planned = {
  kind: 'upgrade';
  name: string;
  from: string | undefined;
  to: string;
  merge: TreeMerge;
  next: PlanNext;
  relies?: readonly Relied[];
  installs?: Installed;
  breaks?: readonly string[];
  switched?: Switched;
  addOns?: readonly AddOnMove[];
  rewrites?: readonly string[];
  first?: true;
  personOnly?: true;
  suggests?: readonly Suggested[];
  unwalled?: Unwalled;
};

/** What the steps and workflows an upgrade brings rely on, as its preview says it: left out where they rely on nothing. */
const reliesSaid = Effect.fn('reliesSaid')(function* (factory: Factory, base: readonly Entry[], now: readonly Entry[]) {
  const relies = yield* reliedOn(factory, base, now);
  return relies.length ? { relies } : {};
});

/**
 * `nemia factory upgrade --dry-run`: the merge an upgrade would make, what merges cleanly and each conflict, the settings it drops, the
 * plan's digest and the upgrade line that files it. Nothing written. Refused as `upgradeAsked` refuses: a factory made by hand is
 * refused with the takeover's own preview among its ways out.
 */
const previewed = Effect.fn('previewed')(function* (args: Args) {
  const home = yield* StoreRoot;
  const asked = yield* upgradeAsked(args, 'nemia factory upgrade --dry-run', 'Nothing was written.', false);
  const { factory, from, to, render, base, switched, moves } = asked;
  const { merge, rewrites } = yield* tried(() => mergeOf(home, factory.name, base, render, switched));
  const next = yield* tried(() => nextOf(home, asked, args));
  return {
    kind: 'upgrade',
    name: factory.name,
    from,
    to,
    merge,
    next,
    ...(switched ? { switched } : {}),
    ...movesSaid(moves),
    ...rewritesSaid(rewrites),
    ...personSaid(yield* tried(() => personOnlyOf(asked))),
    ...unwalledSaid(asked.unwalled),
    ...(yield* tried(() => suggestsSaid(base, render.entries, asked.accepts))),
    ...(yield* reliesSaid(factory, base, render.entries)),
    ...(yield* tried(() => installsSaid(factory, base, render))),
    ...(yield* tried(() => breaksSaid(factory.name, merge, entriesIn(treeDir(home, factory.name)), render))),
  } satisfies Planned;
});

/**
 * The factory `args` name where it is made from no template and asked add-ons alone, so it takes its first ones on the empty template
 * (`firstAddOnsAsked`); none where the upgrade is a templated factory's, or asks a template or a version, which `upgradeAsked` refuses.
 */
const firstOf = Effect.fn('firstOf')(function* (args: Args) {
  if (!attachGiven(args).length || wordsGiven(args, 'detach').length) return undefined;
  if (textOf(args, 'template') !== undefined || textOf(args, 'to') !== undefined) return undefined;
  const factory = yield* filedFactory(textOf(args, 'factory') ?? '', 'upgrade');
  return factory.template === undefined ? factory : undefined;
});

/**
 * The first add-ons of `factory`, made from no template (`firstOf`): previewed under `--dry-run`, else written, held to the `--plan` its
 * preview printed, since an add-on brings code its steps run.
 */
const firstTaken = Effect.fn('firstTaken')(function* (args: Args, factory: Factory) {
  const dry = args.dryRun === DRY_RUN_ALL;
  const verb = `nemia factory upgrade${dry ? ' --dry-run' : ''}`;
  const notDone = dry ? 'Nothing was written.' : 'Nothing was upgraded.';
  const asked = yield* firstAddOnsAsked(factory, {
    attach: attachGiven(args),
    renames: renamesGiven(args),
    accept: wordsGiven(args, 'accept'),
    decline: wordsGiven(args, 'decline'),
    sets: setsGiven(args),
    verb,
    notDone,
  });
  const { render, template, moves, merge } = asked;
  const { name } = factory;
  const digest = planDigest(factory, render, BLANK);
  const line = (...last: string[]) => `nemia factory upgrade ${[name, ...askedWords(args, BLANK), ...last].map(shellArg).join(' ')}`;
  const to = template.version;
  const suggests = yield* tried(() => suggestsSaid([], render.entries, template.accepts ?? []));
  const installs = yield* tried(() => installsSaid(factory, [], render));
  const personOnly = movesPersonOnly(moves, template.addOns, installs.installs);
  if (dry) {
    const next = { line: line('--plan', digest), digest, dropped: render.dropped };
    const relies = yield* reliesSaid(factory, [], render.entries);
    return {
      kind: 'upgrade',
      name,
      from: undefined,
      to,
      merge,
      next,
      addOns: moves,
      first: true,
      ...suggests,
      ...relies,
      ...installs,
      ...personSaid(personOnly),
    } satisfies Planned;
  }
  yield* filedByAPerson(personOnly, name, name, notDone);
  const plan = textOf(args, 'plan');
  if (plan !== digest)
    return yield* Effect.fail(
      new (plan === undefined ? Invalid : Conflict)({
        message: `${verb}: ${plan === undefined ? 'an add-on brings code the steps run, so it is attached only by a plan a person previewed' : `--plan ${plan} is not the plan now: the factory's file, the add-on or its settings changed since it was previewed`}. ${notDone}`,
        details: { kind: 'Factory', name, remedies: previewFixes(asOf(name, args)) },
      }),
    );
  yield* broughtServersHeld(factory, [], render.entries, verb, notDone);
  const file = yield* firstAddOnsTaken(asked);
  return {
    name,
    from: undefined,
    to,
    file,
    dropped: render.dropped,
    conflicts: 0,
    addOns: moves,
    first: true,
    ...suggests,
  } satisfies Upgraded;
});

/** What `nemia factory upgrade` filed: the factory, the versions, its file, the settings dropped, and the conflicts it waits on. */
type Upgraded = {
  name: string;
  from: string | undefined;
  to: string;
  file: string;
  dropped: readonly string[];
  removed?: readonly string[];
  conflicts: number;
  addOns?: readonly AddOnMove[];
  first?: true;
  suggests?: readonly Suggested[];
  unwalled?: Unwalled;
};

/**
 * A templated factory's upgrade written into its file (`FACTORY_UPGRADE`). Refused, nothing written, besides what `planHeld` and
 * `filedByAPerson` refuse, where it changes the factory's instruction with no conflict and the caller does not hold
 * `factory-instruction` (`Forbidden`).
 */
const upgradeFiled = Effect.fn('upgradeFiled')(function* (args: Args) {
  const verb = 'nemia factory upgrade';
  const notDone = 'Nothing was upgraded.';
  const home = yield* StoreRoot;
  const asked = yield* upgradeAsked(args, verb, notDone);
  const personOnly = yield* tried(() => personOnlyOf(asked));
  yield* filedByAPerson(personOnly, asked.factory.name, asked.factory.name, notDone);
  const { factory, from, to, source, render, base, switched, addOns, moves, accepts } = yield* tried(() =>
    planHeld(home, asked, args, verb, notDone),
  );
  yield* broughtServersHeld(factory, base, render.entries, verb, notDone);
  const merge = yield* tried(() => mergeOf(home, factory.name, base, render, switched).merge);
  if (instructionChanged(merge, yield* tried(() => entriesIn(treeDir(home, factory.name)))))
    yield* keptJudged('factory-instruction', factory.name, {
      object: { kind: 'Factory', name: factory.name },
      field: 'spec.instruction',
      does: "an upgrade that changes the factory's instruction",
      notDone,
    });
  const door = yield* FactoryDoor;
  const now = yield* filedFactory(factory.name, 'upgrade');
  const template = {
    source,
    version: to,
    ...(asked.at.from === undefined ? {} : { from: asked.at.from }),
    ...(addOns.length ? { addOns } : {}),
    ...(accepts.length
      ? { accepts, acceptedAt: acceptedAtOf(factory.template.acceptedAt, accepts, new Date(yield* Clock.currentTimeMillis).toISOString()) }
      : {}),
  };
  const file = yield* door.factories.rewrite({ ...now, template, settings: render.params });
  const suggests = yield* tried(() => suggestsSaid(base, render.entries, accepts));
  const removed = render.dropped.filter((key) => asked.removed.includes(key));
  const dropped = render.dropped.filter((key) => !asked.removed.includes(key));
  return {
    name: factory.name,
    from,
    to,
    file,
    dropped,
    ...(removed.length ? { removed } : {}),
    conflicts: merge.conflicts.length,
    ...movesSaid(moves),
    ...suggests,
    ...unwalledSaid(asked.unwalled),
  };
});

/**
 * `nemia factory upgrade`: the version wanted, the template's source and the settings it renders with written into the factory's
 * file; the daemon merges it. One that changes the settings, a `--set` given or one dropped, is held to its preview's `--plan`
 * (`planHeld`).
 */
export const FACTORY_UPGRADE: Served<Upgraded | Planned> = {
  ...FACTORY_UPGRADE_WORDS,
  handler: (args) =>
    Effect.gen(function* () {
      const first = yield* firstOf(args);
      if (first !== undefined) return yield* firstTaken(args, first);
      return yield* args.dryRun === DRY_RUN_ALL ? previewed(args) : upgradeFiled(args);
    }),
};

/**
 * The text of the file `given` resolves a conflict with, refused where it is not there (`Invalid`).
 * @param given The path of the file, as typed.
 * @param args The words of the choice, for its refusal's way out.
 */
function fileText(given: string, args: Args) {
  const file = path.resolve(given);
  const name = textOf(args, 'factory') ?? '';
  if (!fs.existsSync(file) || !fs.statSync(file).isFile())
    throw new Invalid({
      message: `There is no file at ${file} to resolve the conflict with. Nothing was resolved.`,
      details: {
        kind: 'Factory',
        name,
        causes: [{ reason: 'FieldValueInvalid', field: 'file' }],
        remedies: fileFixes({ factory: name, call: resolveCall(name, args) }),
      },
    });
  return fs.readFileSync(file, 'utf8');
}

/**
 * The choice `args` give, written for one conflict of the upgrade under way — another version wanted, or a template of another name
 * than the base's (a switch) — for that version and that template. Refused, nothing written: the factory as an upgrade is (`rendered`);
 * a base whose version no status names, the template at a version no upgrade is filed to yet (naming that upgrade, to file first), a
 * template that no longer renders at the version wanted, or no upgrade under way (`Conflict`);
 * an address that is no conflict of the merge (`NotFound`, naming those there are); and a `--file` that is not there (`Invalid`).
 */
const resolved = Effect.fn('resolved')(function* (args: Args) {
  const home = yield* StoreRoot;
  const verb = 'nemia factory resolve';
  const notDone = 'Nothing was resolved.';
  const filed = yield* filedFactory(textOf(args, 'factory') ?? '', 'upgrade');
  const last = yield* (yield* FactoryDoor).status.read(FactoryName.read(filed.name));
  const { factory, from, base, status } = yield* tried(() => rendered(home, filed, last, verb, notDone));
  const to = factory.template.version;
  const refused = { factory: factory.name, call: resolveCall(factory.name, args) } satisfies UpgradeAsked;
  if (from === undefined)
    return yield* Effect.fail(
      new Conflict({
        message: `${verb}: no status names the version ${factory.name}'s base was applied at, so no upgrade of it can be merged. ${notDone}`,
        details: { kind: 'Factory', name: factory.name, remedies: unfiledFixes(refused) },
      }),
    );
  const offered = yield* offeredSettings(factory, home);
  const sets = setsOf(factory.settings ?? {});
  const read = yield* renderedOrNot(renderedAt(factory.template, { sets, addOns: factory.template.addOns, offered }));
  const ahead = read.version !== undefined && read.version !== to ? read.version : undefined;
  const sameTemplate = read.name === undefined || status?.template === undefined || mergeBaseOf(status.template, read.name) === 'common';
  if (ahead !== undefined && to === from && sameTemplate)
    return yield* Effect.fail(
      new Conflict({
        message: `${verb}: no upgrade of ${factory.name} to ${ahead} is filed yet, and a conflict its preview showed is resolved for that upgrade. ${notDone}`,
        details: { kind: 'Factory', name: factory.name, remedies: unfiledFixes(refused, ahead) },
      }),
    );
  const render = yield* judgedTo({ verb, factory, at: factory.template, to, notDone, args, call: refused.call, picks: [] }, read);
  const switched = switchOf(status, render);
  const same = yield* sameVersionOf(factory.template, status, base, render, switched, factory.template.addOns ?? [], false);
  if (to === from && switched === undefined && same !== 'params')
    return yield* Effect.fail(
      new Conflict({
        message: `${verb}: no upgrade of ${factory.name} is under way, so it has no conflict to resolve. ${notDone}`,
        details: { kind: 'Factory', name: factory.name, remedies: unfiledFixes(refused) },
      }),
    );
  const merging = { from, to, template: render.name, base: digestOf(base) };
  const proposals = proposalsFor(readResolutions(home, factory.name), merging);
  const phases = yield* phasesNamed(factory.name, proposals);
  const ours = yield* tried(() => entriesIn(treeDir(home, factory.name)));
  const due = renamesSince(base, render.renames);
  const merged = upgradeMerge(factory.name, base, ours, render.entries, switched !== undefined, proposals, phases, due);
  return yield* resolvedWith(home, args, factory, merging, merged, ours);
});

/**
 * What `nemia factory resolve` wrote: the factory, the conflict, the version, its file, the text both sides compose where the choice was
 * both (`text`), the conflicts still waiting for a choice and those of them that may take both (`leftBoth`), the proposal it made of the
 * conflict's owner where it made one (`proposed`, the owner's kind and name), and the proposals the merge waits on to apply (`waits`).
 */
type Resolved = {
  name: string;
  at: string;
  to: string;
  file: string;
  text?: string;
  left: string[];
  leftBoth: string[];
  proposed?: ResolutionOwner & { readonly proposal: string };
  waits: string[];
};

/**
 * The owner `key` of `factory` (`ownerOfKey`) as `merge` composes its files with `choices` (`ownerObjects`), handed to the proposer the
 * program was given (`ResolutionProposer`): proposed at the version it is at now, by the caller the session's token names, or its removal.
 * Refused as `ownerObjects` refuses (`Invalid`), and as the proposer refuses. The proposal's name.
 */
const proposedResolution = Effect.fn('proposedResolution')(function* (
  factory: Templated,
  to: string,
  key: string,
  merge: TreeMerge,
  choices: Readonly<Record<string, Choice>>,
  ours: readonly Entry[],
  conflicts: readonly string[],
) {
  const owner = ownerOfKey(key);
  const tree = new Map(ours.flatMap((e) => (textIn(e.bytes) === null ? [] : [[e.path, textIn(e.bytes) ?? ''] as const])));
  const objects = yield* tried(() => ownerObjects({ factory: factory.name, owner, conflicts }, merge, choices, tree));
  const title = `Upgrade ${factory.name} to ${to}: resolve ${ownerSaid(key)}`;
  return yield* (yield* ResolutionProposer)(factory.name, objects, title, 'The choices made for its conflicts compose it.');
});

/** The refusal of a choice for `at`, which is none of `conflicts`, those of the upgrade to `to` of the factory `refused` names. */
const noSuchConflict = (refused: UpgradeAsked, to: string, at: string, conflicts: readonly string[]) =>
  new NotFound({
    message: `${at} is no conflict of ${refused.factory}'s upgrade to ${to}; ${conflicts.length ? `its conflicts: ${conflicts.join(', ')}` : 'it has none'}. Nothing was resolved.`,
    details: {
      kind: 'Factory',
      name: refused.factory,
      causes: [{ reason: 'FieldValueNotFound', field: at }],
      remedies: conflictFixes(refused, conflicts),
    },
  });

/**
 * The choice `args` give for one conflict of `read`'s merge, the upgrade of `factory` named by `merging` — its versions, its template and
 * the digest of its base — written (`resolved`), beside the choices already made for that merge (`choicesFor`); where an owner's
 * proposal resolves the conflict (`read.owners`) and each conflict of that owner then has a choice, the owner proposed as the choices
 * compose it (`proposedResolution`) against the tree's files `ours`, and recorded by its key beside them. Refused, no choice
 * recorded: an address that is no conflict of the merge (`NotFound`); a `--file` not there (`Invalid`); and a conflict of an owner whose
 * proposal still waits (`Conflict`, naming the lines that approve and decline it); and as `proposedResolution` refuses, whose judgement
 * reads the choices from the file, so they are written before it and what was there is put back (`resolutionsPutBack`).
 */
const resolvedWith = Effect.fn('resolvedWith')(function* (
  home: string,
  args: Args,
  factory: Templated,
  merging: MergeAt,
  read: UpgradeMerge,
  ours: readonly Entry[],
) {
  const { to } = merging;
  const { merge } = read;
  const refused = { factory: factory.name, call: resolveCall(factory.name, args) } satisfies UpgradeAsked;
  const at = textOf(args, 'conflict') ?? '';
  const conflicts = merge.conflicts.map((c) => c.at);
  const conflict = merge.conflicts.find((c) => c.at === at);
  if (conflict === undefined) return yield* Effect.fail(noSuchConflict(refused, to, at, conflicts));
  const choice = yield* tried(() => choiceOf(args, conflict, (file) => fileText(file, args)));
  const owner = read.owners.get(at);
  const waiting = owner === undefined ? undefined : read.resolved.get(owner);
  if (waiting?.resolution === 'proposed' && waiting.proposal !== undefined)
    return yield* Effect.fail(
      new Conflict({
        message: `The conflicts of ${owner === undefined ? '' : ownerSaid(owner)} are resolved by the proposal ${waiting.proposal.name}, which is ${waiting.proposal.phase}. Nothing was resolved.`,
        details: { kind: 'Factory', name: factory.name, remedies: waitingFixes(refused, waiting.proposal.name) },
      }),
    );
  const kept = readResolutions(home, factory.name);
  const held = choicesHeld(choicesFor(kept, merging), kept?.seen, merge.conflicts);
  const choices = { ...held, [at]: choice };
  const seen: Record<string, string> = Object.fromEntries(
    merge.conflicts.filter((c) => Object.hasOwn(choices, c.at)).map((c) => [c.at, conflictDigest(c)]),
  );
  const proposals: Record<string, string> = Object.fromEntries(Object.entries(proposalsFor(kept, merging)).filter(([o]) => o !== owner));
  const written = () => {
    const { proposals: _was, ...others } = kept ?? {};
    writeResolutions(home, factory.name, {
      ...others,
      to,
      template: merging.template,
      base: merging.base,
      choices,
      seen,
      ...(Object.keys(proposals).length ? { proposals } : {}),
    });
  };
  yield* tried(written);
  let proposed: Resolved['proposed'];
  const own = conflicts.filter((one) => read.owners.get(one) === owner);
  if (owner !== undefined && own.every((one) => Object.hasOwn(choices, one))) {
    const proposal = yield* proposedResolution(factory, to, owner, merge, choices, ours, own).pipe(
      Effect.onError(() => Effect.sync(() => resolutionsPutBack(home, factory.name, kept))),
    );
    proposals[owner] = proposal;
    yield* tried(written);
    proposed = { ...ownerOfKey(owner), proposal };
  }
  const composed = compose(merge, choices);
  const left = 'pending' in composed ? composed.pending : [];
  const waits = [...new Set(read.owners.values())].flatMap((w) => {
    if (w === owner) return proposed === undefined ? [] : [proposed.proposal];
    const r = read.resolved.get(w);
    return r?.resolution === 'proposed' && r.proposal !== undefined ? [r.proposal.name] : [];
  });
  return {
    name: factory.name,
    at,
    to,
    file: resolutionsFile(home, factory.name),
    ...(args.both === true && typeof choice !== 'string' ? { text: choice.text } : {}),
    left: left.map((c) => c.at),
    leftBoth: left.filter((c) => c.both !== undefined).map((c) => c.at),
    ...(proposed === undefined ? {} : { proposed }),
    waits,
  } satisfies Resolved;
});

/**
 * `nemia factory resolve`: the person's choice for one conflict of an upgrade; for the conflicts of an owner — a Workflow, an Agent, a
 * Skill, a Hire or the Factory — once each has one, the proposal of that owner, to approve; the daemon merges once each conflict has a
 * choice and each such proposal applied.
 */
export const FACTORY_RESOLVE: Served<Resolved> = {
  ...FACTORY_RESOLVE_WORDS,
  handler: (args) => resolved(args),
};
