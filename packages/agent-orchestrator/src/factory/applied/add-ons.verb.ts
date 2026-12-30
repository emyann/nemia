/**
 * A factory's add-ons read from their places: the template with each of them in it, opened as one template (`treesRead`,
 * `assembledFrom`), and the list a factory is to have once some are attached, moved or detached (`addOnsWanted`). Each is pinned by its
 * version and the digest of its files: one read at another version, or with other files under its version, is said as a fault
 * (`pins.ts`), so nothing a factory runs changes by itself.
 */
import { Effect, Layer } from 'effect';
import { tried } from '../../runtime-client.ts';
import { Conflict, Invalid, isRefusal, NotFound } from '../../refusal/refusal.ts';
import { openedTree, problemLine } from '../../template/template.store.ts';
import { templateReads, treeKey, type TemplateReads } from '../../template/readings.verb.ts';
import { addOnRenamesIn, addOnSpec, BLOCK_NAME, isAddOn } from '../../template/index.ts';
import { TemplateSource } from '../../template/door/templates.model.ts';
import { addOnPlace, TemplateDoor } from '../../template/door/templates.store.ts';
import { catalogNamed, sourceGiven } from '../../template/door/templates.ts';
import type { FactoryAddOn, PackageFrom, TemplateAt } from '../factory.ts';
import { factoryOrNone } from '../door/factories.store.ts';
import {
  changedFixes,
  heldTwiceFixes,
  newNameFixes,
  plugFixes,
  type RefusedCall,
  renameFixes,
  replacedFixes,
  undetachedFixes,
} from '../../fixes/index.ts';
import type { Rename } from '../../../contracts/workflow-renames.contract.ts';
import type { Brought } from '../../script-gone/script-gone.ts';
import { StepBringer, type StepBrought } from '../../script-gone/script-gone.store.ts';
import { addOnsUnfit, addOnsUnready, faultWords, type PinRead } from './pins.ts';
import { renamesRefusal } from './renames.ts';
import { builtinGone, successorOf } from './successor.verb.ts';
import { addOnHeld, addOnPlace as placeAmong, takesOver } from '../upgrade/index.ts';
import { catalogPackage, fetchedBlock, fetchedPackage, templateRead } from './from-catalog.verb.ts';

/**
 * The add-on at `source`, or in its repository at its commit where it was taken from a catalog (`from`), a block taken alone as the
 * add-on of that one block (`fetchedBlock`), checked by itself.
 */
const addOnAt = Effect.fn('addOnAt')(function* (source: string, from: PackageFrom | undefined, as?: string) {
  const block = catalogNamed(source)?.block;
  const place =
    from === undefined
      ? yield* addOnPlace(source)
      : block === undefined
        ? yield* fetchedPackage(from)
        : yield* fetchedBlock(from, block, as);
  const tree = yield* (yield* TemplateDoor).templates.read(TemplateSource.read(place));
  const reads = yield* templateReads();
  return { tree, checked: yield* tried(() => reads.checked(tree)) };
});

/** Why the add-on read as `tree` and `checked` cannot be attached, a line each: its problems, or its kind; none where it can. */
const addOnProblems = ({ checked }: Effect.Success<ReturnType<typeof addOnAt>>) =>
  isAddOn(checked.folder) ? checked.problems.map(problemLine) : [`its nemia.yaml is not of kind AddOn`];

/**
 * The add-on `pin` names read from its place, by itself: its tree and its files, or why it does not read, in the refusal's words, with the
 * builtin add-on it was renamed to where it was a builtin one that is gone.
 */
const pinRead = Effect.fn('pinRead')(function* (pin: FactoryAddOn) {
  const at = yield* addOnAt(pin.source, pin.from, pin.as).pipe(
    Effect.catchIf(isRefusal, (refusal) => Effect.succeed({ why: refusal.message })),
  );
  if ('why' in at) {
    const gone = pin.from === undefined && (yield* builtinGone(pin.source));
    const renamed = gone ? yield* successorOf(addOnHeld(pin)) : undefined;
    const read = { now: null, why: at.why, ...(renamed === undefined ? {} : { renamed }) } satisfies PinRead as PinRead;
    return { pin, tree: undefined, read };
  }
  const { tree, checked } = at;
  const problems = addOnProblems(at);
  if (problems.length || typeof checked.version !== 'string' || tree.digest === undefined)
    return { pin, tree, read: { now: null, why: problems.join('\n') } satisfies PinRead as PinRead };
  return { pin, tree, read: { now: { version: checked.version, digest: tree.digest } } satisfies PinRead as PinRead };
});

/**
 * The template's tree and each of its add-ons' (`pinRead`), read from their places, the thread given up after each: every file a render
 * of them reads. An add-on is read on its own, so one that does not read hides no other.
 * @param template The template's source, as the factory records it, and where it is pinned if a catalog's.
 * @param addOns The add-ons pinned, in order; none reads the template alone.
 */
export const treesRead = Effect.fn('treesRead')(function* (template: TemplateAt, addOns: readonly FactoryAddOn[]) {
  const place = yield* templateRead(template);
  const tree = yield* (yield* TemplateDoor).templates.read(TemplateSource.read(place));
  const pins = yield* Effect.forEach(addOns, (pin) => Effect.tap(pinRead(pin), () => Effect.yieldNow));
  return { place, tree, pins };
});

/**
 * The add-on attached to the factory `factory` that inserts the step `step` into its workflow `workflow`, the first of them; `none` where
 * none does, and `unknown` where the factory or one of its add-ons does not read: it is asked to say more of a failure, never to refuse.
 * @param factory The factory's name, or undefined for the default factory.
 * @param workflow The workflow's name.
 * @param step The step's name.
 */
export const addOnInserting: StepBrought = Effect.fn('addOnInserting')(
  function* (factory: string | undefined, workflow: string, step: string) {
    const reads = yield* templateReads();
    let brought: Brought = 'none';
    for (const pin of (yield* factoryOrNone(factory))?.template?.addOns ?? []) {
      const { tree } = yield* pinRead(pin);
      if (tree === undefined) brought = 'unknown';
      else if (addOnSpec(reads.checked(tree).folder).insert?.some((one) => one.node === step && one.workflow.includes(workflow)))
        return { addOn: pin.name };
    }
    return brought;
  },
  Effect.catchCause(() => Effect.succeed('unknown' as const)),
);

/** What names the add-on that brings a step (`StepBringer`), for a program that files the steps of a factory's runs: the api's app. */
export const stepBringerLayer = Layer.succeed(StepBringer)(addOnInserting);

/** The trees a render is made of, as `treesRead` read them. */
type TreesRead = Effect.Success<ReturnType<typeof treesRead>>;

/**
 * What `read` is to the key of a render: the template's place and tree, and each add-on's pin with its tree and what it read as; none
 * where a tree has no digest to be known by.
 * @param read The trees read.
 */
export const treesKey = (read: TreesRead) => {
  const { place, tree, pins } = read;
  return [tree, ...pins.flatMap((one) => one.tree ?? [])].some((one) => one.digest === undefined)
    ? undefined
    : [place, treeKey(tree), pins.map((one) => [one.pin, one.tree === undefined ? null : treeKey(one.tree), one.read])];
};

/**
 * The template of `read` with its add-ons in it, opened as one template, and the digest of the template's own files; or every problem, a
 * line each, with the template's version and, where add-ons are why, each as data (`addOns`): one that is not the one pinned, and what
 * `assembledTree` refuses of one.
 * @param template The template's source, as the factory records it, and where it is pinned if a catalog's.
 * @param addOns The add-ons pinned, in order; none opens the template alone.
 * @param read The trees read of them.
 * @param reads What checks and assembles a tree.
 */
export const assembledFrom = Effect.fn('assembledFrom')(function* (
  template: TemplateAt,
  addOns: readonly FactoryAddOn[],
  read: TreesRead,
  reads: TemplateReads,
) {
  const { place, tree, pins } = read;
  const digest = tree.digest ?? '';
  if (addOns.length === 0) return { opened: openedTree(place, yield* tried(() => reads.checked(tree))), digest };
  const unready = addOnsUnready(pins);
  if (unready !== undefined) {
    const { version } = yield* tried(() => reads.checked(tree));
    const problems = unready.faults.map((one) => faultWords(one, addOns));
    return { problems, name: tree.name, addOns: unready, ...(typeof version === 'string' ? { version } : {}) };
  }
  const trees = pins.flatMap(({ pin, tree: own }) => (own === undefined ? [] : [{ ...own, source: pin.from?.repository ?? pin.source }]));
  const whole = yield* reads.assembled({ ...tree, source: template.from?.repository ?? template.source }, trees);
  if (whole.problems.length === 0) return { opened: openedTree(place, whole), digest };
  const unfit = addOnsUnfit(addOns, whole.problems);
  return {
    problems: whole.problems.map(problemLine),
    name: whole.name,
    ...(typeof whole.version === 'string' ? { version: whole.version } : {}),
    ...(unfit === undefined ? {} : { addOns: unfit }),
  };
});

/** The refusal of `given`, a builtin add-on that is gone, naming the one it was renamed to; undefined where none says it was. */
const oldNameRefused = Effect.fnUntraced(function* (given: string, held: readonly FactoryAddOn[], words: string, call: RefusedCall) {
  if (!(yield* builtinGone(given))) return undefined;
  const now = yield* successorOf(addOnHeld(held.find((one) => one.name === given) ?? { name: given, version: '0.0.0' }));
  if (now === undefined) return undefined;
  return new NotFound({
    message: `${words}: the add-on ${given} is called ${now.name} now.`,
    details: { kind: 'Template', name: given, remedies: newNameFixes(call, given, now.source) },
  });
});

/**
 * The add-on `given` names, pinned as its place holds it now, with the names it had; refused, naming `verb`, where it is no add-on or does
 * not pass its check, and with its new name where it was renamed.
 */
const pinned = Effect.fn('pinned')(function* (
  given: string,
  verb: string,
  notDone: string,
  held: readonly FactoryAddOn[],
  renamed: string | undefined,
  call: RefusedCall,
) {
  const from = yield* catalogPackage(given, 'add-on', call);
  const source = from === undefined ? sourceGiven(given) : given;
  const block = catalogNamed(source)?.block;
  const kept = block === undefined || from === undefined ? undefined : held.find((one) => one.source === source)?.as;
  const as = block === 'workflow' ? (renamed ?? kept) : undefined;
  const old = from === undefined ? yield* oldNameRefused(source, held, verb, call) : undefined;
  if (old !== undefined) return yield* Effect.fail(old);
  const at = yield* addOnAt(source, from, as);
  const { tree, checked } = at;
  const problems = addOnProblems(at);
  if (problems.length || typeof checked.version !== 'string' || tree.digest === undefined)
    return yield* Effect.fail(
      new Invalid({
        message: `${verb}: ${source} is no add-on to attach:\n${problems.join('\n')}\n${notDone}`,
        details: { kind: 'Template', name: tree.name, causes: [{ reason: 'FieldValueInvalid', field: 'addOns' }] },
      }),
    );
  const spec = addOnSpec(checked.folder);
  const plugsInto = [
    ...(spec.needs?.workflow === undefined ? [] : [spec.needs.workflow.name]),
    ...(spec.insert ?? []).flatMap((insert) => insert.workflow),
    ...Object.keys(spec.extend ?? {}).map((key) => key.split('/')[0] ?? key),
  ];
  const add = {
    name: tree.name,
    source,
    version: checked.version,
    digest: tree.digest,
    ...(as === undefined ? {} : { as }),
    ...(from !== undefined && { from }),
  } satisfies FactoryAddOn;
  return { add, plugsInto, was: addOnRenamesIn(checked.folder).addOns };
});

/** The kind of block an add-on stands for where it is a block taken alone from a catalog (`agent/writer@<catalog>`); none for an add-on. */
const blockOf = (one: FactoryAddOn) => catalogNamed(one.source)?.block;

/** How a refusal says what `one` is: a block taken alone, of its kind, or an add-on. */
const formOf = (one: FactoryAddOn) => {
  const block = blockOf(one);
  return block === undefined ? 'an add-on' : `the ${block} block`;
};

/**
 * What an upgrade asks of a factory's add-ons: the sources to attach or move, the names to detach, the words of its refusals, and the call
 * their ways out make again.
 */
type AddOnsAsked = {
  factory: string;
  attach: readonly string[];
  detach: readonly string[];
  renames: readonly Rename[];
  verb: string;
  notDone: string;
  call: RefusedCall;
};

/** Why a rename is refused, in words. */
const RENAME_REFUSED = {
  NotAttached: 'this call attaches no such block',
  NotAWorkflow: 'only a workflow takes another name',
  RenamedTwice: 'it is given two names',
  NameTaken: 'another block is given the same name',
} satisfies Record<NonNullable<ReturnType<typeof renamesRefusal>>['reason'], string>;

/** The refusal of the renames `asked` makes where one is badly named or names a block it cannot rename; undefined where each is taken. */
function renamesInvalid(asked: AddOnsAsked) {
  const { factory, verb, notDone } = asked;
  const details = { kind: 'Factory', name: factory, causes: [{ reason: 'FieldValueInvalid', field: 'renames' }] } as const;
  const badName = asked.renames.find((r) => !BLOCK_NAME.test(r.name));
  if (badName !== undefined)
    return new Invalid({
      message: `${verb}: ${JSON.stringify(badName.name)} is no name for a workflow: it is not lowercase words joined by dashes. ${notDone}`,
      details: { ...details, remedies: renameFixes('BadName') },
    });
  const refused = renamesRefusal(
    asked.attach.map((given) => ({ given, block: catalogNamed(given)?.block ?? null })),
    asked.renames,
  );
  if (refused === null) return undefined;
  return new Invalid({
    message: `${verb}: cannot rename ${refused.block}: ${RENAME_REFUSED[refused.reason]}. ${notDone}`,
    details: { ...details, remedies: renameFixes(refused.reason) },
  });
}

/**
 * The refusal of an add-on this filing attaches that plugs into a workflow block the factory holds under another name, where there is one:
 * the add-on finds the workflow by the block's own name.
 * @param wanted The add-ons the factory is to have.
 * @param plugs Each add-on attached now, and the workflows it plugs into.
 * @param asked What the filing asks, for the words of the refusal.
 */
function plugLost(
  wanted: readonly FactoryAddOn[],
  plugs: readonly { add: FactoryAddOn; plugsInto: readonly string[] }[],
  asked: AddOnsAsked,
) {
  const moved = wanted.flatMap((one) => {
    const original = blockOf(one) === 'workflow' ? catalogNamed(one.source)?.name : undefined;
    return original !== undefined && one.as !== undefined && one.as !== original ? [{ one, original }] : [];
  });
  for (const { add, plugsInto } of plugs) {
    const lost = moved.find(({ original }) => plugsInto.includes(original));
    if (lost !== undefined)
      return new Conflict({
        message: `${asked.verb}: ${add.name} plugs into the workflow ${lost.original}, which ${asked.factory} holds as ${lost.one.as} (${lost.one.source}). ${asked.notDone}`,
        details: {
          kind: 'Factory',
          name: asked.factory,
          causes: [{ reason: 'FieldValueInvalid', field: 'renames' }],
          remedies: plugFixes(add.name, lost.original),
        },
      });
  }
  return undefined;
}

/**
 * The refusal of an add-on attached whose files changed under the version the factory has, or that would replace one of another form under
 * its name; undefined where neither is so.
 * @param one The add-on attached.
 * @param held The add-ons the factory has.
 * @param taken What is to have its name so far; undefined for nothing.
 * @param asked What the filing asks, for the refusal's words and ways out.
 */
function attachRefused(one: FactoryAddOn, held: readonly FactoryAddOn[], taken: FactoryAddOn | undefined, asked: AddOnsAsked) {
  const { factory, verb, notDone } = asked;
  const before = held.find((other) => other.name === one.name);
  if (one.from === undefined && before?.version === one.version && before.digest !== one.digest)
    return new Conflict({
      message: `${verb}: ${factory} has the add-on ${one.name} at ${one.version}, and ${one.source} holds other files under that version. ${notDone}`,
      details: { kind: 'Factory', name: factory, remedies: changedFixes(one.name, one.source, one.version) },
    });
  if (taken === undefined || blockOf(taken) === blockOf(one)) return undefined;
  return new Conflict({
    message: `${verb}: ${one.name} is ${formOf(taken)} ${factory} already has (${taken.source}), and ${one.source} is ${formOf(one)} attached under the same name, which would replace it. ${notDone}`,
    details: {
      kind: 'Factory',
      name: factory,
      causes: [{ reason: 'FieldValueDuplicate', field: 'addOns' }],
      remedies: replacedFixes(asked, one.name, taken === before),
    },
  });
}

/** The names of `held` that are the add-on called `name` now, by its own name or one it had (`was`). */
const sameAs = (held: readonly FactoryAddOn[], name: string, was: ReturnType<typeof addOnRenamesIn>['addOns']) =>
  held.map(addOnHeld).flatMap((one) => (one.name === name || takesOver(one, { name, addOns: was }) ? [one.name] : []));

/**
 * `wanted` with the add-on `one` in it: in the place of the one of its name, or of the one it was called before (`was`), or last; refused
 * where the factory has it under two names.
 */
function placed(
  one: FactoryAddOn,
  was: ReturnType<typeof addOnRenamesIn>['addOns'],
  wanted: ReadonlyMap<string, FactoryAddOn>,
  asked: AddOnsAsked,
) {
  const { factory, verb, notDone } = asked;
  const held = [...wanted.values()];
  const place = placeAmong({ name: one.name, addOns: was }, held.map(addOnHeld));
  if (place.kind === 'Renamed') return new Map([...wanted].map(([name, other]) => (name === place.from ? [one.name, one] : [name, other])));
  if (place.kind !== 'Taken') return new Map([...wanted, [one.name, one]]);
  return new Conflict({
    message: `${verb}: ${factory} has ${sameAs(held, one.name, was).join(' and ')}, which are one add-on, called ${one.name} now. ${notDone}`,
    details: {
      kind: 'Factory',
      name: factory,
      causes: [{ reason: 'FieldValueDuplicate', field: 'addOns' }],
      remedies: heldTwiceFixes(asked, place.from),
    },
  });
}

/**
 * The add-ons of a factory holding `held` once `asked` is done: each attached pinned as it is now, in the place of the one of its name, or
 * of the one it was called before (`addOnPlace` of the upgrade), or last, each detached gone. Refused: one the factory has under its new
 * name and a former one, or typed by a former one (`Conflict`, `NotFound`, naming both); one that does not pass (`Invalid`); one whose
 * files changed under the version the factory has
 * (`Conflict`), but one taken from a catalog, which its commit pins; a block taken alone and an add-on under one name (`Conflict`, since
 * the one would replace the other unasked); and a detach of one the factory does not have (`NotFound`, naming those it has).
 * @param held The add-ons the factory has, in order.
 * @param asked What is asked of them: the factory's name, the renames of the workflow blocks it attaches, its refusals' words and the call
 *   refused.
 */
export const addOnsWanted = Effect.fn('addOnsWanted')(function* (held: readonly FactoryAddOn[], asked: AddOnsAsked) {
  const { factory, verb, notDone } = asked;
  let wanted = new Map(held.map((one) => [one.name, one]));
  for (const name of asked.detach)
    if (!wanted.delete(name)) {
      const has = held.length ? `it has ${held.map((one) => one.name).join(', ')}` : 'it has none';
      return yield* Effect.fail(
        new NotFound({
          message: `${verb}: ${factory} has no add-on named ${name}: ${has}. ${notDone}`,
          details: { kind: 'Factory', name: factory, remedies: undetachedFixes(name) },
        }),
      );
    }
  const invalid = renamesInvalid(asked);
  if (invalid !== undefined) return yield* Effect.fail(invalid);
  const plugs: { add: FactoryAddOn; plugsInto: string[] }[] = [];
  for (const given of asked.attach) {
    const {
      add: one,
      plugsInto,
      was,
    } = yield* pinned(given, verb, notDone, held, asked.renames.find((r) => r.block === given)?.name, asked.call);
    plugs.push({ add: one, plugsInto });
    const clash = attachRefused(one, held, wanted.get(one.name), asked);
    if (clash !== undefined) return yield* Effect.fail(clash);
    const next = placed(one, was, wanted, asked);
    if (next instanceof Conflict) return yield* Effect.fail(next);
    wanted = next;
  }
  const lost = plugLost([...wanted.values()], plugs, asked);
  if (lost !== undefined) return yield* Effect.fail(lost);
  return [...wanted.values()];
});
