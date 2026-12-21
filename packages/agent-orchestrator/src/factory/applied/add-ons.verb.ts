/**
 * A factory's add-ons read from their places: the template with each of them in it, opened as one template (`assembledAt`), and the list a
 * factory is to have once some are attached, moved or detached (`addOnsWanted`). Each is pinned by its version and the digest of its
 * files: one read at another version, or with other files under its version, is refused, so nothing a factory runs changes by itself.
 */
import { Effect } from 'effect';
import { tried } from '../../runtime-client.ts';
import { Conflict, Invalid, NotFound } from '../../refusal/refusal.ts';
import { assembledTree, checkedTree, openedTree, packageSkillNames, problemLine } from '../../template/template.store.ts';
import { isAddOn } from '../../template/index.ts';
import { TemplateSource } from '../../template/door/templates.model.ts';
import { addOnPlace, TemplateDoor } from '../../template/door/templates.store.ts';
import { catalogNamed, sourceGiven } from '../../template/door/templates.ts';
import { VERSION } from '../../version/version.store.ts';
import type { FactoryAddOn, PackageFrom, TemplateAt } from '../factory.ts';
import { catalogPackage, fetchedBlock, fetchedPackage, templateRead } from './from-catalog.verb.ts';

/**
 * The add-on at `source`, or in its repository at its commit where it was taken from a catalog (`from`), a block taken alone as the
 * add-on of that one block (`fetchedBlock`), checked by itself.
 */
const addOnAt = Effect.fn('addOnAt')(function* (source: string, from: PackageFrom | undefined) {
  const block = catalogNamed(source)?.block;
  const place =
    from === undefined ? yield* addOnPlace(source) : block === undefined ? yield* fetchedPackage(from) : yield* fetchedBlock(from, block);
  const tree = yield* (yield* TemplateDoor).templates.read(TemplateSource.read(place));
  return { tree, checked: yield* tried(() => checkedTree(tree, packageSkillNames())) };
});

/** Why the add-on read now is not the one `pin` names: at another version, or other files under that version; null where it is. */
function pinRefusal(pin: FactoryAddOn, now: { version: unknown; digest?: string | undefined }) {
  if (now.version !== pin.version)
    return `The add-on ${pin.name} at ${pin.source} is at version ${String(now.version)}, and the factory has it at ${pin.version}: put ${pin.version} back there, or move to the other with nemia factory upgrade <factory> --add-on ${pin.source}.`;
  if (now.digest !== pin.digest)
    return `The files of the add-on ${pin.name} at ${pin.source} changed under version ${pin.version}: give the add-on a new version for the change, or put its files back.`;
  return null;
}

/**
 * The template at `source` with `addOns` in it, opened as one template, and the digest of the template's own files; or every problem, a
 * line each: an add-on that is not the one pinned, and what `assembledTree` refuses.
 * @param template The template's source, as the factory records it, and where it is pinned if a catalog's.
 * @param addOns The add-ons pinned, in order; none opens the template alone.
 */
export const assembledAt = Effect.fn('assembledAt')(function* (template: TemplateAt, addOns: readonly FactoryAddOn[]) {
  const { source } = template;
  const place = yield* templateRead(template);
  const tree = yield* (yield* TemplateDoor).templates.read(TemplateSource.read(place));
  if (addOns.length === 0) return { opened: yield* tried(() => openedTree(place, tree, packageSkillNames())), digest: tree.digest ?? '' };
  const read = yield* Effect.forEach(addOns, (pin) => Effect.map(addOnAt(pin.source, pin.from), (now) => ({ pin, now })));
  const moved = read.flatMap(({ pin, now }) => pinRefusal(pin, { version: now.checked.version, digest: now.tree.digest }) ?? []);
  if (moved.length) return { problems: moved, name: tree.name };
  return yield* tried(() => {
    const trees = read.map(({ pin, now }) => ({ ...now.tree, source: pin.from?.repository ?? pin.source }));
    const { name, files, digest, problems, version } = assembledTree(
      { ...tree, source: template.from?.repository ?? source },
      trees,
      VERSION,
      packageSkillNames(),
    );
    if (problems.length) return { problems: problems.map(problemLine), name, ...(typeof version === 'string' ? { version } : {}) };
    return { opened: openedTree(place, { name, files, digest, problems }, packageSkillNames()), digest: tree.digest ?? '' };
  });
});

/** The add-on `given` names, pinned as its place holds it now; refused, naming `verb`, where it is no add-on or does not pass its check. */
const pinned = Effect.fn('pinned')(function* (given: string, verb: string, notDone: string) {
  const from = yield* catalogPackage(given, 'add-on');
  const source = from === undefined ? sourceGiven(given) : given;
  const { tree, checked } = yield* addOnAt(source, from);
  const problems = isAddOn(checked.folder) ? checked.problems.map(problemLine) : [`its nemia.yaml is not of kind AddOn`];
  if (problems.length || typeof checked.version !== 'string' || tree.digest === undefined)
    return yield* Effect.fail(
      new Invalid({
        message: `${verb}: ${source} is no add-on to attach:\n${problems.join('\n')}\n${notDone}`,
        details: { kind: 'Template', name: tree.name, causes: [{ reason: 'FieldValueInvalid', field: 'addOns' }] },
      }),
    );
  return {
    name: tree.name,
    source,
    version: checked.version,
    digest: tree.digest,
    ...(from !== undefined && { from }),
  } satisfies FactoryAddOn;
});

/** The kind of block an add-on stands for where it is a block taken alone from a catalog (`agent/writer@<catalog>`); none for an add-on. */
const blockOf = (one: FactoryAddOn) => catalogNamed(one.source)?.block;

/** How a refusal says what `one` is: a block taken alone, of its kind, or an add-on. */
const formOf = (one: FactoryAddOn) => {
  const block = blockOf(one);
  return block === undefined ? 'an add-on' : `the ${block} block`;
};

/** What an upgrade asks of a factory's add-ons: the sources to attach or move, the names to detach, and the words of its refusals. */
type AddOnsAsked = { factory: string; attach: readonly string[]; detach: readonly string[]; verb: string; notDone: string };

/**
 * The add-ons of a factory holding `held` once `asked` is done: each attached pinned as it is now, in the place of the one of its name or
 * last, each detached gone. Refused: one that does not pass (`Invalid`); one whose files changed under the version the factory has
 * (`Conflict`), but one taken from a catalog, which its commit pins; a block taken alone and an add-on under one name (`Conflict`, since
 * the one would replace the other unasked); and a detach of one the factory does not have (`NotFound`, naming those it has).
 * @param held The add-ons the factory has, in order.
 * @param asked What is asked of them, with the factory's name and the words its refusals carry.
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
          details: { kind: 'Factory', name: factory },
        }),
      );
    }
  for (const given of asked.attach) {
    const one = yield* pinned(given, verb, notDone);
    const before = held.find((other) => other.name === one.name);
    if (one.from === undefined && before?.version === one.version && before.digest !== one.digest)
      return yield* Effect.fail(
        new Conflict({
          message: `${verb}: ${factory} has the add-on ${one.name} at ${one.version}, and ${one.source} holds other files under that version: give the add-on a new version. ${notDone}`,
          details: { kind: 'Factory', name: factory },
        }),
      );
    const taken = wanted.get(one.name);
    if (taken !== undefined && blockOf(taken) !== blockOf(one))
      return yield* Effect.fail(
        new Conflict({
          message: `${verb}: ${one.name} is ${formOf(taken)} ${factory} already has (${taken.source}), and ${one.source} is ${formOf(one)} attached under the same name, which would replace it: detach ${one.name} first if that is meant. ${notDone}`,
          details: { kind: 'Factory', name: factory, causes: [{ reason: 'FieldValueDuplicate', field: 'addOns' }] },
        }),
      );
    wanted.set(one.name, one);
  }
  return [...wanted.values()];
});
