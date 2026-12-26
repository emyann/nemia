/**
 * A factory's add-ons read from their places: the template with each of them in it, opened as one template (`assembledAt`), and the list a
 * factory is to have once some are attached, moved or detached (`addOnsWanted`). Each is pinned by its version and the digest of its
 * files: one read at another version, or with other files under its version, is said as a fault (`pins.ts`), so nothing a factory runs
 * changes by itself.
 */
import { Effect } from 'effect';
import { tried } from '../../runtime-client.ts';
import { Conflict, Invalid, isRefusal, NotFound } from '../../refusal/refusal.ts';
import { assembledTree, checkedTree, openedTree, packageSkillNames, problemLine } from '../../template/template.store.ts';
import { addOnSpec, BLOCK_NAME, isAddOn } from '../../template/index.ts';
import { TemplateSource } from '../../template/door/templates.model.ts';
import { addOnPlace, TemplateDoor } from '../../template/door/templates.store.ts';
import { catalogNamed, sourceGiven } from '../../template/door/templates.ts';
import { VERSION } from '../../version/version.store.ts';
import type { FactoryAddOn, PackageFrom, TemplateAt } from '../factory.ts';
import { changedFixes, plugFixes, type RefusedCall, renameFixes, replacedFixes, undetachedFixes } from '../../fixes/index.ts';
import type { Rename } from '../../../contracts/workflow-renames.contract.ts';
import { addOnsUnfit, addOnsUnready, faultWords, type PinRead } from './pins.ts';
import { renamesRefusal } from './renames.ts';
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
  return { tree, checked: yield* tried(() => checkedTree(tree, packageSkillNames())) };
});

/** Why the add-on read as `tree` and `checked` cannot be attached, a line each: its problems, or its kind; none where it can. */
const addOnProblems = ({ checked }: Effect.Success<ReturnType<typeof addOnAt>>) =>
  isAddOn(checked.folder) ? checked.problems.map(problemLine) : [`its nemia.yaml is not of kind AddOn`];

/** The add-on `pin` names read from its place, by itself: its tree and its files, or why it does not read, in the refusal's words. */
const pinRead = Effect.fn('pinRead')(function* (pin: FactoryAddOn) {
  const at = yield* addOnAt(pin.source, pin.from, pin.as).pipe(
    Effect.catchIf(isRefusal, (refusal) => Effect.succeed({ why: refusal.message })),
  );
  if ('why' in at) return { pin, tree: undefined, read: { now: null, why: at.why } satisfies PinRead as PinRead };
  const { tree, checked } = at;
  const problems = addOnProblems(at);
  if (problems.length || typeof checked.version !== 'string' || tree.digest === undefined)
    return { pin, tree, read: { now: null, why: problems.join('\n') } satisfies PinRead as PinRead };
  return { pin, tree, read: { now: { version: checked.version, digest: tree.digest } } satisfies PinRead as PinRead };
});

/**
 * The template at `source` with `addOns` in it, opened as one template, and the digest of the template's own files; or every problem, a
 * line each, with the template's version and, where add-ons are why, each as data (`addOns`): one that is not the one pinned, each read
 * on its own so one that does not read hides no other, and what `assembledTree` refuses of one.
 * @param template The template's source, as the factory records it, and where it is pinned if a catalog's.
 * @param addOns The add-ons pinned, in order; none opens the template alone.
 */
export const assembledAt = Effect.fn('assembledAt')(function* (template: TemplateAt, addOns: readonly FactoryAddOn[]) {
  const { source } = template;
  const place = yield* templateRead(template);
  const tree = yield* (yield* TemplateDoor).templates.read(TemplateSource.read(place));
  if (addOns.length === 0) return { opened: yield* tried(() => openedTree(place, tree, packageSkillNames())), digest: tree.digest ?? '' };
  const read = yield* Effect.forEach(addOns, pinRead);
  const unready = addOnsUnready(read);
  if (unready !== undefined)
    return yield* tried(() => {
      const { version } = checkedTree(tree, packageSkillNames());
      const problems = unready.faults.map((one) => faultWords(one, addOns));
      return { problems, name: tree.name, addOns: unready, ...(typeof version === 'string' ? { version } : {}) };
    });
  return yield* tried(() => {
    const trees = read.flatMap(({ pin, tree: own }) => (own === undefined ? [] : [{ ...own, source: pin.from?.repository ?? pin.source }]));
    const { name, files, digest, problems, version } = assembledTree(
      { ...tree, source: template.from?.repository ?? source },
      trees,
      VERSION,
      packageSkillNames(),
    );
    if (problems.length) {
      const unfit = addOnsUnfit(addOns, problems);
      return {
        problems: problems.map(problemLine),
        name,
        ...(typeof version === 'string' ? { version } : {}),
        ...(unfit === undefined ? {} : { addOns: unfit }),
      };
    }
    return { opened: openedTree(place, { name, files, digest, problems }, packageSkillNames()), digest: tree.digest ?? '' };
  });
});

/** The add-on `given` names, pinned as its place holds it now; refused, naming `verb`, where it is no add-on or does not pass its check. */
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
  return { add, plugsInto };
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

/**
 * The add-ons of a factory holding `held` once `asked` is done: each attached pinned as it is now, in the place of the one of its name or
 * last, each detached gone. Refused: one that does not pass (`Invalid`); one whose files changed under the version the factory has
 * (`Conflict`), but one taken from a catalog, which its commit pins; a block taken alone and an add-on under one name (`Conflict`, since
 * the one would replace the other unasked); and a detach of one the factory does not have (`NotFound`, naming those it has).
 * @param held The add-ons the factory has, in order.
 * @param asked What is asked of them: the factory's name, the renames of the workflow blocks it attaches, its refusals' words and the call
 *   refused.
 */
export const addOnsWanted = Effect.fn('addOnsWanted')(function* (held: readonly FactoryAddOn[], asked: AddOnsAsked) {
  const { factory, verb, notDone } = asked;
  const wanted = new Map(held.map((one) => [one.name, one]));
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
    const { add: one, plugsInto } = yield* pinned(
      given,
      verb,
      notDone,
      held,
      asked.renames.find((r) => r.block === given)?.name,
      asked.call,
    );
    plugs.push({ add: one, plugsInto });
    const clash = attachRefused(one, held, wanted.get(one.name), asked);
    if (clash !== undefined) return yield* Effect.fail(clash);
    wanted.set(one.name, one);
  }
  const lost = plugLost([...wanted.values()], plugs, asked);
  if (lost !== undefined) return yield* Effect.fail(lost);
  return [...wanted.values()];
});
